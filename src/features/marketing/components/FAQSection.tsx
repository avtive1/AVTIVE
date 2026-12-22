import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { GradientHeading } from "./GradientHeading";

const FAQ_ITEMS = [
  {
    id: "item-1",
    question:
      "How can I get early access to the Avtive App and be among the first users?",
    answer:
      "To get early access to Avtive, you can create your free Avtive account directly or join our waitlist on the website. Early users get priority access to our digital business card app and upcoming mobile releases.",
  },
  {
    id: "item-2",
    question: "How can Avtive App help me grow my professional network?",
    answer:
      "Avtive helps professionals grow their network by making contact sharing faster and easier. With our digital business card, you can share your profile, contact details, and links instantly through NFC, QR, or a simple digital card link, while also using smart follow-ups to stay connected.",
  },
  {
    id: "item-3",
    question:
      "How does Avtive ensure data security and privacy for its users?",
    answer:
      "Avtive is built with strong privacy and security controls so you can safely use your digital business card and share only the details you want. We use secure data practices, protected storage, and flexible privacy settings to help you control what is visible on your profile.",
  },
  {
    id: "item-4",
    question: "Can I customize my digital business card on Avtive App?",
    answer:
      "Yes, Avtive lets you customize your digital business card with your name, brand details, profile information, contact details, and links. You can create a card that matches your personal or business identity and choose what others can see when you share it.",
  },
] as const;

export function FAQSection() {
  return (
    <section className="m-auto max-w-[1800px] px-4 lg:px-[7%] 2xl:px-[10%]">
      <div id="faqs" className="mb-4 scroll-mt-20 px-0 py-12 md:mt-6 md:px-4">
        <div className="mb-10 md:mb-20">
          <GradientHeading
            heading="Frequently Asked Questions"
            styles="mb-2 !max-w-[710px] text-center !text-3xl md:!text-4xl"
          />
          <p className="text-center text-base font-medium text-graphite md:text-xl">
            Need Help? Reach Out to Us on{" "}
            <a
              href="mailto:info@avtive.app"
              className="cursor-pointer text-deepblue underline-offset-2 hover:underline"
            >
              Email
            </a>{" "}
            or{" "}
            <a
              href="https://wa.me/923125175041"
              target="_blank"
              rel="noopener noreferrer"
              className="cursor-pointer text-deepblue underline-offset-2 hover:underline"
            >
              Whatsapp.
            </a>
          </p>
        </div>

        <Accordion
          type="single"
          collapsible
          className="m-auto w-full md:w-[80%]"
        >
          {FAQ_ITEMS.map((item) => (
            <AccordionItem
              key={item.id}
              value={item.id}
              className="mb-4 rounded-2xl border bg-lightgray"
            >
              <AccordionTrigger className="px-4 py-6 hover:no-underline md:px-10 md:py-8">
                <span className="text-left text-sm font-bold md:text-xl">
                  {item.question}
                </span>
              </AccordionTrigger>
              <AccordionContent className="px-4 pb-5 text-sm text-gray-700 md:px-10 md:text-lg">
                <p>{item.answer}</p>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
