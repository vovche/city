// The 23 joints of everybody's rig. No Babylon imports.
export const PEOPLE_BONES = [
  'Root',
  'pelvis',
  'spine_01',
  'spine_02',
  'spine_03',
  'neck_01',
  'head',
  'clavicle_l',
  'upperarm_l',
  'lowerarm_l',
  'hand_l',
  'clavicle_r',
  'upperarm_r',
  'lowerarm_r',
  'hand_r',
  'thigh_l',
  'calf_l',
  'foot_l',
  'ball_l',
  'thigh_r',
  'calf_r',
  'foot_r',
  'ball_r',
] as const;
export type PeopleBone = (typeof PEOPLE_BONES)[number];

/** Index of a joint in every per-bone array. */
export const BONE = Object.fromEntries(PEOPLE_BONES.map((name, i) => [name, i])) as Record<
  PeopleBone,
  number
>;

/** Parent joint per PEOPLE_BONES entry (-1 for Root); parents come before their children. */
export const BONE_PARENT: readonly number[] = [
  -1, 0, 1, 2, 3, 4, 5, 4, 7, 8, 9, 4, 11, 12, 13, 1, 15, 16, 17, 1, 19, 20, 21,
];
