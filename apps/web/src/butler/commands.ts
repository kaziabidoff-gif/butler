/** Our fork's installer. The published create-talorys would replace Butler with upstream. */
const cli = "node packages/create-talorys/dist/cli.js";

export const OUR_COMMANDS = {
  update: `${cli} update --dir ../butler-deploy`,
  resetPassword: `${cli} reset-password --dir ../butler-deploy`,
};
