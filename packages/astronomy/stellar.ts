// Stellar diameter relative to the Sun, specific to the primary for multiple systems.
export const stellar: Record<string, { ratio: number; age?: string; mass?: string; source: string }> = {
  'HIP 32349': { ratio: 1.711, age: '약 2억~2억 5천만 년', source: 'astro-ph/0306604' },
  'HIP 37279': { ratio: 2.048, source: 'astro-ph/0312068' },
  'HIP 71683': { ratio: 1.224, source: 'astro-ph/0312068' },
  'HIP 71681': { ratio: 0.863, source: 'astro-ph/0312068' },
  'HIP 69673': { ratio: 25.4, age: '약 71억 년', mass: '태양의 약 1.08배', source: '1109.4425' },
}
