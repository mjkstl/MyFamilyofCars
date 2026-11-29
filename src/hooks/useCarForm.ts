import { useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';

import { searchMakes, getModelsForMake } from '@/utils/nhtsa';
import { EPA_FIRST_YEAR, getEpaMakes, getEpaModels, getEpaTrims } from '@/utils/fuelEconomy';
import { CLASSIC_MAKES } from '@/data/classicMakes';
import { durationQuestion } from '@/config/carForm';
import type { Car, CarStatus, OwnershipDuration } from '@/types/database';

export type VehicleSheet = 'year' | 'make' | 'model' | 'trim' | null;

/**
 * Every field of the Add / Edit car form plus the slide-up list logic
 * for Year → Make → Model → Trim.
 *
 * Why a hook: v2 shows the same fields two ways — a 4-step sheet when
 * adding, one scrolling form when editing. Before slice 2 all of this
 * lived inside one 970-line screen; keeping it in one hook means both
 * layouts share exactly the same rules (what clears what, which list
 * comes from where) instead of two copies drifting apart.
 *
 * `autoAdvance`: after a pick, open the next list — but only if that
 * next field is still empty, so fixing just the year of a finished car
 * does not drag you through Make and Model again.
 */
export function useCarForm(editingCar: Car | null, initialMemberId: string | undefined, autoAdvance: boolean) {
  const [memberId, setMemberId] = useState<string | undefined>(initialMemberId);
  const [status, setStatus] = useState<CarStatus>(editingCar?.status ?? 'current');
  const [ownershipDuration, setOwnershipDuration] = useState<OwnershipDuration | null>(editingCar?.ownership_duration ?? null);
  const [year, setYear] = useState(editingCar ? String(editingCar.year) : '');
  const [make, setMake] = useState(editingCar?.make ?? '');
  const [model, setModel] = useState(editingCar?.model ?? '');
  const [trim, setTrim] = useState(editingCar?.trim ?? '');
  const [color, setColor] = useState<string | null>(editingCar?.color ?? null);
  const [nickname, setNickname] = useState(editingCar?.nickname ?? '');
  const [memories, setMemories] = useState(editingCar?.memories ?? '');
  const [funFact, setFunFact] = useState(editingCar?.fun_fact ?? '');
  const [photoUri, setPhotoUri] = useState<string | null>(null);

  // Which field is a free-text box instead of a list ("Not listed? Type it").
  const [makeTyped, setMakeTyped] = useState(false);
  const [modelTyped, setModelTyped] = useState(false);
  const [trimTyped, setTrimTyped] = useState(false);
  const [makeSuggestions, setMakeSuggestions] = useState<string[]>([]);

  const [sheet, setSheet] = useState<VehicleSheet>(null);
  const [makeOptions, setMakeOptions] = useState<string[]>([]);
  const [makeNote, setMakeNote] = useState<string | null>(null);
  const [modelOptions, setModelOptions] = useState<string[]>([]);
  const [trimOptions, setTrimOptions] = useState<string[]>([]);
  const [listLoading, setListLoading] = useState(false);

  // Each list request gets a number; a slow, older answer is ignored if a
  // newer request was made meanwhile (e.g. year changed mid-load).
  const makeReq = useRef(0);
  const modelReq = useRef(0);
  const trimReq = useRef(0);

  // `forYear` is passed in when Make opens straight after a Year pick:
  // in that same tap `year` still holds the OLD value (React state only
  // updates on the next render), which made the list fall back to the
  // classic brands. Found in the slice 2 screenshots.
  const openMake = async (forYear = year) => {
    setSheet('make');
    const id = ++makeReq.current;
    const yNum = Number(forYear);
    const yOk = forYear.length === 4 && Number.isInteger(yNum);
    if (yOk && yNum >= EPA_FIRST_YEAR) {
      setListLoading(true);
      const epa = await getEpaMakes(yNum);
      if (id !== makeReq.current) return;
      setListLoading(false);
      if (epa.length > 0) {
        setMakeOptions(epa);
        setMakeNote(`Brands sold in the US in ${yNum}.`);
        return;
      }
    }
    setListLoading(false);
    setMakeOptions([...CLASSIC_MAKES]);
    setMakeNote(yOk ? 'Classic and current brands.' : 'Pick the year first to see only the brands sold that year.');
  };

  const openModel = async (forMake = make, forYear = year) => {
    setSheet('model');
    const id = ++modelReq.current;
    setModelOptions([]);
    const y = Number(forYear);
    if (!forMake.trim() || forYear.length !== 4) return;
    setListLoading(true);
    // EPA names first (1984+) so the Trim list can match them exactly;
    // NHTSA for older cars or makes EPA does not know.
    let models = await getEpaModels(y, forMake.trim());
    if (models.length === 0) models = await getModelsForMake(forMake.trim(), y);
    if (id !== modelReq.current) return;
    setModelOptions(models);
    setListLoading(false);
  };

  /** Loads EPA trims. Returns how many were found so the caller can
   * decide whether to open the Trim list. */
  const loadTrims = async (forModel: string, forMake = make, forYear = year): Promise<number> => {
    const id = ++trimReq.current;
    setTrimOptions([]);
    const y = Number(forYear);
    if (forYear.length !== 4 || !Number.isInteger(y) || !forMake.trim() || !forModel.trim()) return 0;
    setListLoading(true);
    const options = await getEpaTrims(y, forMake.trim(), forModel.trim());
    if (id !== trimReq.current) return 0;
    setTrimOptions(options);
    setListLoading(false);
    return options.length;
  };

  const openTrim = async () => {
    setSheet('trim');
    await loadTrims(model);
  };

  const closeSheet = () => {
    // Bump every request so a late answer cannot reopen or refill a list.
    makeReq.current += 1;
    modelReq.current += 1;
    trimReq.current += 1;
    setListLoading(false);
    setSheet(null);
  };

  const chooseYear = (value: string) => {
    setSheet(null);
    const changed = value !== year;
    if (changed) {
      setYear(value);
      // Same make, different year: model and trim lists must reload.
      setModelOptions([]);
      setTrimOptions([]);
    }
    if (autoAdvance && !make.trim() && !makeTyped) void openMake(value);
  };

  const chooseMake = (value: string) => {
    setSheet(null);
    makeReq.current += 1;
    setMakeSuggestions([]);
    const changed = value !== make;
    if (changed) {
      setMake(value);
      setModel('');
      setTrim('');
      setModelOptions([]);
      setTrimOptions([]);
    }
    if (autoAdvance && (changed || !model.trim()) && !modelTyped) void openModel(value);
  };

  const chooseModel = async (value: string) => {
    setSheet(null);
    const changed = value !== model;
    if (changed) {
      setModel(value);
      setTrim('');
    }
    if (autoAdvance && (changed || !trim.trim()) && !trimTyped) {
      // Only open Trim if EPA actually has options; otherwise the person
      // is done with this step and an empty list would be a dead end.
      const count = await loadTrims(value);
      if (count > 0) setSheet('trim');
    }
  };

  const chooseTrim = (value: string) => {
    setTrim(value);
    setSheet(null);
  };

  /** Typing a make: NHTSA's full make list as suggestions. */
  const typeMake = async (text: string) => {
    setMake(text);
    setModel('');
    setTrim('');
    const id = ++makeReq.current;
    const results = text.trim().length > 0 ? await searchMakes(text) : [];
    if (id === makeReq.current) setMakeSuggestions(results);
  };

  const pickSuggestedMake = (value: string) => {
    makeReq.current += 1;
    setMake(value);
    setMakeSuggestions([]);
  };

  const typeEverything = () => {
    closeSheet();
    setMakeTyped(true);
    setModelTyped(true);
    setTrimTyped(true);
  };

  const backToLists = () => {
    setMakeTyped(false);
    setModelTyped(false);
    setTrimTyped(false);
    setMakeSuggestions([]);
  };

  /** Returns an error message for the screen to show, or null. */
  const pickPhoto = async (): Promise<string | null> => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      return 'Photo access is turned off. Allow photo library access for this app in your device settings, then try again.';
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      allowsEditing: true,
    });
    if (!result.canceled && result.assets[0]) setPhotoUri(result.assets[0].uri);
    return null;
  };

  /** The row to save. null (not undefined) for cleared fields, so
   * clearing a field while editing really clears it — undefined keys are
   * dropped from the update. */
  const carDetails = () => ({
    nickname: nickname.trim(),
    trim: trim.trim() || null,
    make: make.trim(),
    model: model.trim(),
    year: Number(year),
    status,
    ownership_duration: durationQuestion(status) ? ownershipDuration : null,
    color: color ?? null,
    memories: memories.trim() || null,
    fun_fact: funFact.trim() || null,
  });

  const reset = () => {
    setStatus('current');
    setOwnershipDuration(null);
    setYear('');
    setMake('');
    setModel('');
    setTrim('');
    setColor(null);
    setNickname('');
    setMemories('');
    setFunFact('');
    setPhotoUri(null);
    backToLists();
    closeSheet();
  };

  return {
    fields: { memberId, status, ownershipDuration, year, make, model, trim, color, nickname, memories, funFact, photoUri },
    set: { setMemberId, setStatus, setOwnershipDuration, setModel, setTrim, setColor, setNickname, setMemories, setFunFact },
    typed: { makeTyped, modelTyped, trimTyped, setMakeTyped, setModelTyped, setTrimTyped },
    lists: { sheet, makeOptions, makeNote, modelOptions, trimOptions, listLoading, makeSuggestions },
    actions: {
      openYear: () => setSheet('year'),
      openMake: () => void openMake(),
      openModel: () => void openModel(),
      openTrim,
      closeSheet,
      chooseYear,
      chooseMake,
      chooseModel,
      chooseTrim,
      typeMake,
      pickSuggestedMake,
      typeEverything,
      backToLists,
      pickPhoto,
      loadTrims,
    },
    carDetails,
    reset,
  };
}

export type CarForm = ReturnType<typeof useCarForm>;
