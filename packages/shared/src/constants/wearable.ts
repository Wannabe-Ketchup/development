// 토마토에 입히는 옷. 크리스마스 선물 상자에서 받는다
export const WEARABLE = {
  TREE: 'TREE',
  SNOWMAN: 'SNOWMAN',
  SANTA: 'SANTA',
  RUDOLPH: 'RUDOLPH',
} as const;

// 선물 상자가 고르는 후보. 순서는 뽑는 순번이다
export const WEARABLES = Object.values(WEARABLE);
