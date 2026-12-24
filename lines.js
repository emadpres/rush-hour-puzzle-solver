// What the cars say. Milestone 10 will give each car its own character.

const FIRST = ["I'm in the way!", "Psst, over here!", "Oops, sorry!", "My turn!", "Let me through!"];
const PUSH = { left: "Slide me left.", right: "Slide me right.", up: "Push me up.", down: "Pull me down." };

export const lineFor = (turn, direction) => `${FIRST[turn % FIRST.length]} ${PUSH[direction]}`;
export const LAST_LINE = "Freedom! Bye bye!";
