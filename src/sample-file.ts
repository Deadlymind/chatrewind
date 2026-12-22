import { clubName, sampleText } from "./sample";

/** The sample as the file that a phone would have sent. */
export const sampleFile = (): File => new File([sampleText()], `${clubName()}.txt`, { type: "text/plain" });
