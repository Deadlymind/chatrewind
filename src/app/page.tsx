import { Home } from "@/home/Home";
import { englishSample } from "@/sample-figures";
import { site } from "./site";

const about = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: site.name,
  url: site.address,
  description: site.description,
  applicationCategory: "UtilitiesApplication",
  operatingSystem: "Any",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

export default function Page() {
  return (
    <>
      <script type="application/ld+json">{JSON.stringify(about)}</script>
      <Home english={englishSample()} />
    </>
  );
}
