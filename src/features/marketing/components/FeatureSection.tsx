import { BusinessCards } from "./BusinessCards";

export function FeatureSection() {
  return (
    <section
      id="feature"
      className="relative z-30 -mt-[28vh] scroll-mt-20 bg-white py-10 pt-4 sm:-mt-[34vh] md:-mt-[42vh] md:pt-6 lg:-mt-56"
    >
      <div className="flex flex-col items-center gap-2 bg-white px-2 lg:-mb-8">
        <p className="text-center text-lg font-medium text-graphite md:text-2xl">
          Everything you need in a digital business card app
        </p>
        <h2 className="bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text text-center text-[30px] leading-none font-extrabold text-transparent md:text-[60px]">
          EXPLORE OUR <br /> POWERFUL FEATURES
        </h2>
      </div>
      <BusinessCards />
    </section>
  );
}
