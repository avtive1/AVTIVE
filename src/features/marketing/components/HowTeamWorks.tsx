export function HowTeamWorks() {
  return (
    <>
      <div className="hidden w-full overflow-x-auto p-2 md:p-4 lg:block xl:p-6 2xl:p-8">
        <div className="relative mx-auto min-h-[280px] w-fit min-w-[900px] lg:min-h-[320px] lg:min-w-[1000px] xl:min-h-[360px] xl:min-w-[1200px] 2xl:min-h-[380px] 2xl:min-w-[1300px]">
          {/* Step 1: Sign-up or Register */}
          <div className="absolute top-[0%] left-[0%] mb-6 w-fit rounded-lg border-2 border-dashed border-black px-4 py-3 lg:mb-7 lg:px-5 lg:py-3.5 xl:mb-8 xl:px-6 xl:py-4">
            <span className="bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text text-[14px] leading-[20px] font-normal text-transparent lg:text-[16px] lg:leading-[22px] xl:text-[17px] xl:leading-[24px] 2xl:text-[18px] 2xl:leading-[25px]">
              Sign-up or Register
            </span>
          </div>

          {/* Arrow from Sign-up to Dashboard */}
          <div className="absolute top-[calc(0%+60px)] left-[calc(0%+70px)] h-[54px] w-[140px] border-b border-l border-black lg:top-[calc(0%+70px)] lg:left-[calc(0%+85px)] lg:h-[64px] lg:w-[160px] xl:top-[calc(0%+75px)] xl:left-[calc(0%+95px)] xl:h-[68px] xl:w-[170px] 2xl:top-[calc(0%+80px)] 2xl:left-[calc(0%+100px)] 2xl:h-[72px] 2xl:w-[180px]">
            <div className="relative h-full w-full">
              <div className="absolute top-0 left-0 h-[5px] w-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-black lg:h-[6px] lg:w-[6px] 2xl:h-[7px] 2xl:w-[7px]" />
              <div className="absolute right-0 bottom-0 h-[5px] w-[5px] translate-x-1/2 translate-y-1/2 rounded-full bg-black lg:h-[6px] lg:w-[6px] 2xl:h-[7px] 2xl:w-[7px]" />
            </div>
          </div>

          {/* Step 2: Dashboard */}
          <div className="absolute top-[calc(0%+90px)] left-[calc(0%+220px)] mb-6 w-fit rounded-[10px] bg-[#F3F3F3] px-4 py-3 lg:top-[calc(0%+105px)] lg:left-[calc(0%+260px)] lg:mb-7 lg:px-5 lg:py-3.5 xl:top-[calc(0%+112px)] xl:left-[calc(0%+280px)] xl:mb-8 xl:px-6 xl:py-4 2xl:top-[calc(0%+120px)] 2xl:left-[calc(0%+300px)]">
            <span className="text-[16px] leading-[19px] font-bold text-deepblue lg:text-[18px] lg:leading-[21px] xl:text-[19px] xl:leading-[22px] 2xl:text-[20px] 2xl:leading-[24px]">
              Dashboard
            </span>
          </div>

          {/* Arrow from Dashboard to Customize Card */}
          <div className="absolute top-[calc(0%+38px)] left-[calc(0%+350px)] lg:top-[calc(0%+44px)] lg:left-[calc(0%+410px)] xl:top-[calc(0%+47px)] xl:left-[calc(0%+440px)] 2xl:top-[calc(0%+50px)] 2xl:left-[calc(0%+470px)]">
            <div className="relative flex h-[77px] w-[106px] lg:h-[91px] lg:w-[126px] xl:h-[97px] xl:w-[134px] 2xl:h-[103px] 2xl:w-[142px]">
              <div className="h-full w-[32px] border-b border-dashed border-black lg:w-[37px] xl:w-[40px] 2xl:w-[42px]" />
              <div className="h-full w-[74px] border-t border-l border-dashed border-black lg:w-[89px] xl:w-[94px] 2xl:w-[100px]" />
              <svg
                className="absolute top-0 -right-2 -translate-y-1/2"
                width="6"
                height="10"
                viewBox="0 0 8 14"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M1 1L7 7L1 13"
                  stroke="black"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>

          {/* Step 3: Customize Your Card */}
          <div className="absolute top-[calc(0%+22px)] left-[calc(0%+470px)] lg:top-[calc(0%+26px)] lg:left-[calc(0%+550px)] xl:top-[calc(0%+28px)] xl:left-[calc(0%+590px)] 2xl:top-[calc(0%+30px)] 2xl:left-[calc(0%+630px)]">
            <div className="mb-2.5 w-fit rounded-[10px] bg-[#F3F3F3] px-4 py-3 lg:mb-3 lg:px-5 lg:py-3.5 xl:mb-3.5 xl:px-6 xl:py-4">
              <span className="bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text text-[14px] leading-[19px] font-bold text-transparent lg:text-[16px] lg:leading-[22px] xl:text-[17px] xl:leading-[23px] 2xl:text-[18px] 2xl:leading-[25px]">
                Customize Your Card
              </span>
            </div>
            <p className="mt-0 text-center text-[13px] leading-[18px] font-medium text-graphite lg:text-[14px] lg:leading-[20px] xl:text-[15px] xl:leading-[21px] 2xl:text-[16px] 2xl:leading-[23px]">
              Select templates, themes, and <br />
              styles that fit your brand.
            </p>
          </div>

          {/* Flowchart Roles Branch */}
          <div className="absolute top-[calc(0%+52px)] left-[calc(0%+257px)] lg:top-[calc(0%+61px)] lg:left-[calc(0%+300px)] xl:top-[calc(0%+66px)] xl:left-[calc(0%+322px)] 2xl:top-[calc(0%+70px)] 2xl:left-[calc(0%+343px)]">
            <div className="relative h-[151px] w-[206px] lg:h-[176px] lg:w-[241px] xl:h-[189px] xl:w-[258px] 2xl:h-[201px] 2xl:w-[274px]">
              <div className="flex h-[126px] w-full lg:h-[147px] xl:h-[158px] 2xl:h-[168px]">
                <div className="h-full w-[150px] border-b border-dashed border-black lg:w-[175px] xl:w-[188px] 2xl:w-[200px]" />
                <div className="h-full w-[56px] border-t border-l border-dashed border-black lg:w-[66px] xl:w-[70px] 2xl:w-[74px]" />
              </div>
              <div className="flex h-[25px] w-full lg:h-[29px] xl:h-[31px] 2xl:h-[33px]">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="relative h-full w-[55px] border-l border-dashed border-black lg:w-[64px] xl:w-[69px] 2xl:w-[73px]"
                  >
                    <svg
                      className="absolute -bottom-2 left-0 -translate-x-1/2"
                      width="10"
                      height="6"
                      viewBox="0 0 14 8"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M13 1L7 7L0.999999 1"
                        stroke="black"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="absolute top-[calc(0%+218px)] left-[calc(0%+232px)] flex gap-1 lg:top-[calc(0%+254px)] lg:left-[calc(0%+272px)] lg:gap-1.5 xl:top-[calc(0%+272px)] xl:left-[calc(0%+291px)] 2xl:top-[calc(0%+290px)] 2xl:left-[calc(0%+310px)]">
            <div className="mb-2.5 w-fit rounded-[10px] bg-[#E3F3EF] px-3 py-1 lg:mb-3 lg:px-4 xl:mb-3.5">
              <span className="text-[10px] leading-[18px] font-bold text-black lg:text-[11px] lg:leading-[20px] xl:text-[12px] xl:leading-[22px] 2xl:leading-[24px]">
                Role 1
              </span>
            </div>
            <div className="mb-2.5 w-fit rounded-[10px] bg-[#E3F3EF] px-3 py-1 lg:mb-3 lg:px-4 xl:mb-3.5">
              <span className="text-[10px] leading-[18px] font-bold text-black lg:text-[11px] lg:leading-[20px] xl:text-[12px] xl:leading-[22px] 2xl:leading-[24px]">
                Role 2
              </span>
            </div>
            <div className="mb-2.5 flex w-[51px] items-center justify-center rounded-[10px] border border-dashed px-3 py-1 lg:mb-3 lg:w-[60px] lg:px-4 xl:mb-3.5 xl:w-[64px] 2xl:w-[68px]">
              <span className="text-[12px] leading-[18px] font-bold text-black lg:text-[13px] lg:leading-[20px] xl:text-[14px] xl:leading-[22px] 2xl:text-[15px] 2xl:leading-[24px]">
                +
              </span>
            </div>
          </div>

          {/* Bottom flowchart connectors */}
          <div className="absolute top-[calc(0%+150px)] left-[calc(0%+257px)] lg:top-[calc(0%+175px)] lg:left-[calc(0%+300px)] xl:top-[calc(0%+188px)] xl:left-[calc(0%+322px)] 2xl:top-[calc(0%+200px)] 2xl:left-[calc(0%+343px)]">
            <div className="relative h-[126px] w-[206px] lg:h-[147px] lg:w-[241px] xl:h-[158px] xl:w-[258px] 2xl:h-[168px] 2xl:w-[274px]">
              <div className="flex h-[126px] w-full lg:h-[147px] xl:h-[158px] 2xl:h-[168px]">
                <div className="flex h-full w-[183px] items-end border-b border-black lg:w-[214px] xl:w-[229px] 2xl:w-[244px]">
                  <div className="flex h-[25px] w-full lg:h-[29px] xl:h-[31px] 2xl:h-[33px]">
                    {[0, 1, 2].map((idx) => (
                      <div
                        key={idx}
                        className="relative h-full w-[55px] border-l border-black lg:w-[64px] xl:w-[69px] 2xl:w-[73px]"
                      >
                        <div className="absolute top-0 left-0 h-[5px] w-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-black lg:h-[6px] lg:w-[6px] 2xl:h-[7px] 2xl:w-[7px]" />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="h-full w-[23px] border-t border-l border-black lg:w-[27px] xl:w-[29px] 2xl:w-[30px]" />
              </div>
              <div className="absolute top-0 -right-2 h-[5px] w-[5px] -translate-y-1/2 rounded-full bg-black lg:h-[6px] lg:w-[6px] 2xl:h-[7px] 2xl:w-[7px]" />
            </div>
          </div>

          {/* Step 4: Create Your Profile */}
          <div className="absolute top-[calc(0%+128px)] left-[calc(0%+480px)] lg:top-[calc(0%+149px)] lg:left-[calc(0%+560px)] xl:top-[calc(0%+160px)] xl:left-[calc(0%+600px)] 2xl:top-[calc(0%+170px)] 2xl:left-[calc(0%+640px)]">
            <div className="mb-2.5 w-fit rounded-[10px] bg-[#F3F3F3] px-4 py-3 lg:mb-3 lg:px-5 lg:py-3.5 xl:mb-3.5 xl:px-6 xl:py-4">
              <span className="bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text text-[14px] leading-[19px] font-bold text-transparent lg:text-[16px] lg:leading-[22px] xl:text-[17px] xl:leading-[23px] 2xl:text-[18px] 2xl:leading-[25px]">
                Create Your Profile
              </span>
            </div>
            <p className="mt-0 text-center text-[13px] leading-[18px] font-medium text-graphite lg:text-[14px] lg:leading-[20px] xl:text-[15px] xl:leading-[21px] 2xl:text-[16px] 2xl:leading-[23px]">
              Sign up and add your personal, <br />
              professional, and social details.
            </p>
          </div>

          {/* Arrow from Create Profile to Share */}
          <div className="absolute top-[calc(0%+87px)] left-[calc(0%+652px)] lg:top-[calc(0%+102px)] lg:left-[calc(0%+760px)] xl:top-[calc(0%+109px)] xl:left-[calc(0%+815px)] 2xl:top-[calc(0%+116px)] 2xl:left-[calc(0%+870px)]">
            <div className="relative flex h-[63px] w-[69px] lg:h-[74px] lg:w-[81px] xl:h-[79px] xl:w-[87px] 2xl:h-[84px] 2xl:w-[92px]">
              <div className="h-full w-[30px] border-b border-black lg:w-[35px] xl:w-[38px] 2xl:w-[40px]" />
              <div className="h-full w-[39px] border-t border-l border-black lg:w-[46px] xl:w-[49px] 2xl:w-[52px]" />
              <div className="absolute top-0 right-0 h-[5px] w-[5px] -translate-y-1/2 rounded-full bg-black lg:h-[6px] lg:w-[6px] 2xl:h-[7px] 2xl:w-[7px]" />
              <div className="absolute bottom-0 left-0 h-[5px] w-[5px] -translate-x-1/2 translate-y-1/2 rounded-full bg-black lg:h-[6px] lg:w-[6px] 2xl:h-[7px] 2xl:w-[7px]" />
            </div>
          </div>

          {/* Step 5: Share & Stay Connected */}
          <div className="absolute top-[calc(0%+66px)] left-[calc(0%+730px)] lg:top-[calc(0%+77px)] lg:left-[calc(0%+850px)] xl:top-[calc(0%+82px)] xl:left-[calc(0%+910px)] 2xl:top-[calc(0%+88px)] 2xl:left-[calc(0%+970px)]">
            <div className="mb-2.5 w-fit rounded-[10px] bg-[#F3F3F3] px-4 py-3 lg:mb-3 lg:px-5 lg:py-3.5 xl:mb-3.5 xl:px-6 xl:py-4">
              <span className="bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text text-[14px] leading-[19px] font-bold text-transparent lg:text-[16px] lg:leading-[22px] xl:text-[17px] xl:leading-[23px] 2xl:text-[18px] 2xl:leading-[25px]">
                Share &amp; Stay Connected
              </span>
            </div>
            <p className="mt-0 text-center text-[13px] leading-[18px] font-medium text-graphite lg:text-[14px] lg:leading-[20px] xl:text-[15px] xl:leading-[21px] 2xl:text-[16px] 2xl:leading-[23px]">
              Share instantly via tap or scan. <br />
              Avtive handles reminders and follow-ups.
            </p>
          </div>
        </div>
      </div>

      {/* Mobile vertical flowchart */}
      <div className="flex flex-col items-center lg:hidden">
        <div className="my-3.5 w-fit rounded-lg border-2 border-dashed border-black px-6 py-4">
          <span className="bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text text-[18px] leading-[25px] font-normal text-transparent">
            Sign-up or Register
          </span>
        </div>

        <svg width="7" height="76" viewBox="0 0 7 76" fill="none" aria-hidden="true">
          <path d="M3.5 3V73" stroke="black" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="3.5" cy="3.5" r="3.5" fill="black" />
          <circle cx="3.5" cy="72.5" r="3.5" fill="black" />
        </svg>

        <div className="my-3.5 w-fit rounded-[10px] bg-[#F3F3F3] px-6 py-4">
          <span className="text-[20px] leading-[24px] font-bold text-deepblue">
            Dashboard
          </span>
        </div>

        <svg width="7" height="36" viewBox="0 0 7 36" fill="none" aria-hidden="true">
          <path d="M3.5 3L3.5 31" stroke="black" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="3.5" cy="3.5" r="3.5" fill="black" />
          <circle cx="3.5" cy="32.5" r="3.5" fill="black" />
        </svg>

        <div className="flex flex-col items-center">
          <div className="my-3.5 w-fit rounded-[10px] bg-[#F3F3F3] px-6 py-4">
            <span className="bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text text-[18px] leading-[25px] font-bold text-transparent">
              Customize Your Card
            </span>
          </div>
          <p className="mt-0 text-center text-[16px] leading-[23px] font-medium text-graphite">
            Select templates, themes, and <br />
            styles that fit your brand.
          </p>
        </div>

        <div className="my-3.5 ml-10 flex h-[33px] w-fit sm:ml-16">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="relative h-full w-[73px] border-l border-dashed border-black">
              <svg
                className="absolute -bottom-2 left-0 -translate-x-1/2"
                width="14"
                height="8"
                viewBox="0 0 14 8"
                fill="none"
                aria-hidden="true"
              >
                <path d="M13 1L7 7L0.999999 1" stroke="black" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          ))}
        </div>

        <div className="flex gap-1.5">
          <div className="mb-3.5 w-fit rounded-[10px] bg-[#E3F3EF] px-4 py-1">
            <span className="text-[12px] leading-[24px] font-bold text-black">Role 1</span>
          </div>
          <div className="mb-3.5 w-fit rounded-[10px] bg-[#E3F3EF] px-4 py-1">
            <span className="text-[12px] leading-[24px] font-bold text-black">Role 2</span>
          </div>
          <div className="mb-3.5 flex w-[68px] items-center justify-center rounded-[10px] border border-dashed px-4 py-1">
            <span className="text-[15px] leading-[24px] font-bold text-black">+</span>
          </div>
        </div>

        <svg width="7" height="36" viewBox="0 0 7 36" fill="none" aria-hidden="true">
          <path d="M3.5 3L3.5 31" stroke="black" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="3.5" cy="3.5" r="3.5" fill="black" />
          <circle cx="3.5" cy="32.5" r="3.5" fill="black" />
        </svg>

        <div className="flex flex-col items-center justify-center">
          <div className="my-3.5 w-fit rounded-[10px] bg-[#F3F3F3] px-6 py-4">
            <span className="bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text text-[18px] leading-[25px] font-bold text-transparent">
              Create Your Profile
            </span>
          </div>
          <p className="mt-0 text-center text-[16px] leading-[23px] font-medium text-graphite">
            Sign up and add your personal, <br />
            professional, and social details.
          </p>
        </div>

        <svg width="7" height="36" viewBox="0 0 7 36" fill="none" aria-hidden="true">
          <path d="M3.5 3L3.5 31" stroke="black" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="3.5" cy="3.5" r="3.5" fill="black" />
          <circle cx="3.5" cy="32.5" r="3.5" fill="black" />
        </svg>

        <div className="flex flex-col items-center justify-center">
          <div className="my-3.5 w-fit rounded-[10px] bg-[#F3F3F3] px-6 py-4">
            <span className="bg-gradient-to-r from-mintgreen to-deepblue bg-clip-text text-[18px] leading-[25px] font-bold text-transparent">
              Share &amp; Stay Connected
            </span>
          </div>
          <p className="mt-0 text-center text-[16px] leading-[23px] font-medium text-graphite">
            Share instantly via tap or scan. <br />
            Avtive handles reminders and follow-ups.
          </p>
        </div>
      </div>
    </>
  );
}
