import Image from "next/image";

export function HowIndividualWorks() {
  return (
    <>
      {/* Desktop (lg+) */}
      <div className="relative hidden lg:block">
        <div className="relative h-[450px] w-full">
          <Image src="/howitworks/individualline.svg" alt="" fill loading="eager" />
        </div>

        <div className="absolute w-[33%] px-1 text-center lg:top-30 xl:top-21">
          <p className="bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text font-extrabold text-transparent md:text-[16px] lg:text-[22px] xl:text-[26px]">
            Create Your Profile
          </p>
          <p className="font-medium text-graphite lg:mb-4 lg:text-[16px] xl:text-[20px]">
            Sign up and add your personal, professional, and social details.
          </p>
          <div className="relative mx-auto h-[85px] w-[80%] lg:h-[120px] xl:h-[160px]">
            <Image src="/howitworks/createprofile.svg" alt="Create your profile" fill loading="eager" />
          </div>
        </div>

        <div className="absolute left-1/2 w-[33%] -translate-x-1/2 px-1 text-center lg:top-28 xl:top-15">
          <div className="relative mx-auto h-[85px] w-[80%] lg:h-[120px] xl:h-[198px]">
            <Image src="/howitworks/customizecard.svg" alt="Customize your card" fill loading="eager" />
          </div>
          <p className="bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text font-extrabold text-transparent lg:text-[22px] xl:text-[26px]">
            Customize Your Card
          </p>
          <p className="font-medium text-graphite lg:text-[16px] xl:text-[20px]">
            Select templates, themes, and styles that fit your brand.
          </p>
        </div>

        <div className="absolute right-0 w-[33%] px-1 text-center lg:top-30 xl:top-21">
          <p className="bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text font-extrabold text-transparent lg:text-[22px] xl:text-[26px]">
            Share &amp; Stay Connected
          </p>
          <p className="text-[14px] font-medium text-graphite lg:mb-2 lg:text-[16px] xl:text-[20px]">
            Share instantly via tap or scan. Avtive handles reminders and
            follow-ups.
          </p>
          <div className="relative mx-auto h-[80px] w-[80%] lg:h-[120px] xl:h-[198px]">
            <Image src="/howitworks/stayconnected.svg" alt="Share and stay connected" fill loading="eager" />
          </div>
        </div>
      </div>

      {/* Mobile & Tablet (< lg) */}
      <div className="mt-5 space-y-14 lg:hidden">
        <div className="flex flex-col items-center gap-4">
          <div className="relative h-[225px] w-full sm:w-[370px]">
            <Image src="/howitworks/createprofile.svg" alt="Create your profile" fill loading="eager" />
            <p className="absolute top-3 left-3 flex h-[33px] w-[33px] items-center justify-center rounded-full bg-deepblue text-[20px] font-bold text-white sm:left-2">
              1
            </p>
          </div>
          <div className="text-center">
            <p className="bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text text-[30px] font-extrabold text-transparent">
              Create Your Profile
            </p>
            <p className="mx-4 text-center text-[16px] font-medium text-graphite">
              Sign up and add your personal, professional, and social details.
            </p>
          </div>
        </div>

        <div className="flex flex-col items-center gap-4">
          <div className="relative h-[205px] w-full sm:w-[370px]">
            <Image src="/howitworks/customizecard.svg" alt="Customize your card" fill loading="eager" />
            <p className="absolute top-2 left-3 flex h-[33px] w-[33px] items-center justify-center rounded-full bg-deepblue text-[20px] font-bold text-white sm:left-8">
              2
            </p>
          </div>
          <div className="text-center">
            <p className="bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text text-[30px] font-extrabold text-transparent">
              Customize Your Card
            </p>
            <p className="mx-4 text-center text-[16px] font-medium text-graphite">
              Select templates, themes, and styles that fit your brand.
            </p>
          </div>
        </div>

        <div className="flex flex-col items-center gap-4">
          <div className="relative h-[248px] w-full sm:w-[370px]">
            <Image src="/howitworks/stayconnected.svg" alt="Share and stay connected" fill loading="eager" />
            <p className="absolute top-2 left-3 flex h-[33px] w-[33px] items-center justify-center rounded-full bg-deepblue text-[20px] font-bold text-white sm:left-4">
              3
            </p>
          </div>
          <div className="text-center">
            <p className="bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text text-[30px] font-extrabold text-transparent">
              Share &amp; Stay Connected
            </p>
            <p className="mx-4 text-center text-[16px] font-medium text-graphite">
              Share instantly via tap or scan. Avtive handles reminders and
              follow-ups.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
