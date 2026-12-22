import { appManifest } from "@/kit/manifest";
import { site } from "./site";

export const dynamic = "force-static";
export default () =>
  appManifest(site.id, {
    description: site.description,
    themeColor: "#edf1fa",
    backgroundColor: "#edf1fa",
    shortcuts: [
      { name: "Rewind a chat", url: "/editor/" },
      { name: "How it works", url: "/guide/" },
    ],
  });
