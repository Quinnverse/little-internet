// growth: the stored shape of the private garden. It lives ONLY at privateHome.growth, which publicProjection drops.
import { z } from 'zod'
import { ID_PATTERN, isSafeLine } from '../core/validators.ts'

export const MAX_PLANTS = 12
export const MAX_FINDS = 400

const id = z.string().regex(ID_PATTERN)
const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
const line = (max: number) => z.string().max(max).refine(isSafeLine, 'contains characters that are not allowed')

/** A seed the owner planted. `plantedAt` is real time and is the ONLY clock input; the stage is always computed from it. */
export const PlantSchema = z.object({
  id,
  species: line(24).refine((s) => s.length > 0, 'species is empty'),
  plantedAt: iso,
  name: line(40).optional(),
})

/** One small find the owner kept. The entry it made lives in `posts` (private, kind 'collection'). */
export const CollectedFindSchema = z.object({
  /** Local calendar date, YYYY-MM-DD. */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  itemId: id,
  postId: id,
})

export const GrowthSchema = z.object({
  plants: z.array(PlantSchema).max(MAX_PLANTS),
  finds: z.array(CollectedFindSchema).max(MAX_FINDS),
  /** The last time the owner opened the home on a real clock. Never set from the demo clock. */
  lastSeen: iso.optional(),
})

export type Plant = z.infer<typeof PlantSchema>
export type CollectedFind = z.infer<typeof CollectedFindSchema>
export type Growth = z.infer<typeof GrowthSchema>
