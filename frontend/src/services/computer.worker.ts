import { chooseMove } from "./computer";

self.onmessage = ({ data }) => {
  self.postMessage(chooseMove(data.line, data.difficulty));
};
