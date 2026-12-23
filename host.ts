import { isAbsolute, resolve } from "node:path";
import { experimental_defineHostEntry } from "@get-bb/plugin-sdk/host";
import { hostContract } from "./src/contract";
import { InputError, readDiff } from "./src/git";

export default experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
    diff: async ({ cwd, path, base }, { signal }) => {
      if (!isAbsolute(path) && cwd === null) return { failure: `${path} is a relative path; pass an absolute one` };
      try {
        return await readDiff(resolve(cwd ?? "", path), base, signal);
      } catch (error) {
        if (error instanceof InputError) return { failure: error.message };
        throw error;
      }
    },
  },
});
