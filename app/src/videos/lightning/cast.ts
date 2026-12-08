// GH04 cast (face v2). The hero is anonymous in code until the last line: id "ranger".
// Ages: 1942 ≈ 30 y (age 0.05), 1969–73 ≈ 58–61 y (age 0.4), 1976–77 ≈ 64–65 y (age 0.5).
// Hat scorch marks are the video's running thread: 0 before 1942, then one more after every strike (7 at the end).
export { RANGER, PROUD_POSE, SHOCK_POSE } from "./faceTest";
export const AGE = { y1942: 0.05, y1969: 0.4, y1973: 0.42, y1977: 0.5 } as const;
/** scorch marks on the hat at the START of each strike's shot (the strike itself adds one) */
export const SCORCH = { y1942: 0, y1969: 1, y1970: 2, y1972: 3, y1973: 4, y1976: 5, y1977: 6, museum: 7 } as const;
