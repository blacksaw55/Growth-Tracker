/** Reads this device's tracker data (Preview mode, or the signed-in account's local copy). */
import {
  dailyLogRepository,
  fitnessRepository,
  journeyRepository,
  learningRepository,
  nutritionRepository,
  preferencesRepository,
  readFromNamespace,
  weightRepository,
} from '@/services/persistence'
import type { TrackerData } from './accountSetup'

/** Everything saved in one storage copy ('' = Preview mode). Missing stores are left out. */
export async function readDeviceData(namespace: string): Promise<Partial<TrackerData>> {
  return readFromNamespace(namespace, async () => {
    const [preferences, learning, dailyLog, fitness, nutrition, weight, journey] = await Promise.all([
      preferencesRepository.load(),
      learningRepository.load(),
      dailyLogRepository.load(),
      fitnessRepository.load(),
      nutritionRepository.load(),
      weightRepository.load(),
      journeyRepository.load(),
    ])
    const data: Partial<TrackerData> = {}
    if (preferences) data.preferences = preferences
    if (learning) data.learning = learning
    if (dailyLog) data['daily-log'] = dailyLog
    if (fitness) data.fitness = fitness
    if (nutrition) data.nutrition = nutrition
    if (weight) data.weight = weight
    if (journey) data.journey = journey
    return data
  })
}
