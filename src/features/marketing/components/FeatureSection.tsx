import { BusinessCards } from "./BusinessCards";

export function FeatureSection() {
  return (
    <section
      id="feature"
      className="relative z-20 mt-4 scroll-mt-20 bg-white pt-10 pb-14 md:mt-6 md:pt-14 md:pb-20"
    >
      <div className="flex flex-col items-center gap-3 bg-white px-4">
        <p className="text-center text-lg font-medium text-graphite md:text-2xl">
          Everything you need in a digital business card app
        </p>
        <h2 className="bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text text-center text-[30px] leading-tight font-extrabold text-transparent md:text-[54px]">
          EXPLORE OUR <br /> POWERFUL FEATURES
        </h2>
      </div>
      <BusinessCards />
    </section>
  );
}
