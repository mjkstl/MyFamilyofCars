/**
 * The signed-in person's member row and family.
 *
 * Since v2 slice 7 both come from the ONE shared family store
 * (`src/state/FamilyProvider.tsx`). This file stays so the screens that
 * already import from here keep working unchanged. A rename or a new
 * invite link made anywhere shows up everywhere straight away, with no
 * network round-trip.
 */
export { useCurrentFamily, useCurrentMember } from '@/state/FamilyProvider';
