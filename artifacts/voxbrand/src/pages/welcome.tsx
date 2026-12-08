import { Link } from "wouter";
import { useUser } from "@/lib/auth-context";
import { ArrowRight, Blocks, Ear, Languages, ListChecks, ShieldCheck, ShoppingCart } from "lucide-react";
import { Orb } from "@/components/vox/orb";
import { SimBadge } from "@/components/vox/bits";

const FEATURES = [
  { icon: Ear, title: "Listens like a floor rep", body: "Budget, usage, who it is for. It asks the one question a good salesperson would, then stops talking." },
  { icon: Languages, title: "Speaks the way you shop", body: "English, Hindi, or the mix in between. Type when the metro is too loud." },
  { icon: ListChecks, title: "Only real catalogue picks", body: "Recommendations come from the brand's catalogue on the server, never invented on the fly." },
  { icon: ShoppingCart, title: "Cart to checkout, by voice", body: "Add, review totals, confirm with a deliberate tap. No card or OTP fields, ever." },
  { icon: ShieldCheck, title: "Hands off to a human", body: "Ask for support and it raises an escalation with the context already attached." },
  { icon: Blocks, title: "One assistant, many brands", body: "Plug in instructions and a knowledge base to stand up a new storefront voice." },
];

export default function WelcomePage() {
  const { isSignedIn } = useUser();
  const go = isSignedIn ? "/assistant" : "/";
  return (
    <div className="overflow-hidden">
      <section className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 md:grid-cols-[1.2fr_1fr] md:py-24">
        <div className="rise">
          <SimBadge label="Demo platform / brands simulated" />
          <h1 className="font-display mt-6 text-5xl font-extrabold leading-[0.92] md:text-7xl">
            The shop assistant <span className="font-italic-serif font-normal text-primary">who actually knows</span> the shelf.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">VoxBrand is a voice-first shopping companion for Indian customers. Say what you need, hear a straight answer, and move from question to cart without scrolling twelve filters.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={go} className="press inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground" data-testid="link-start">Start talking <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/brands" className="press rounded-full border px-6 py-3 font-semibold" data-testid="link-pick-brand">Pick a brand</Link>
          </div>
        </div>
        <div className="relative grid place-items-center">
          <Orb state="speaking" size={300} />
          <div className="rise absolute -bottom-2 left-0 max-w-[230px] rounded-2xl rounded-bl-md border bg-card p-3 text-sm shadow-lg" style={{ animationDelay: "400ms" }}>"Laptop under 60k for coding, light enough for the bus."</div>
          <div className="rise absolute right-0 top-4 max-w-[220px] rounded-2xl rounded-br-md bg-foreground p-3 text-sm text-background shadow-lg" style={{ animationDelay: "800ms" }}>Two fit. One has 16GB RAM and weighs 1.4kg. Want me to compare?</div>
        </div>
      </section>

      <section className="border-y bg-card/50">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">What it does</p>
          <h2 className="font-display mt-2 max-w-2xl text-4xl font-bold">Less chatbot. More the person at the counter who has used every model.</h2>
          <div className="mt-10 grid gap-px overflow-hidden rounded-3xl border bg-border md:grid-cols-3">
            {FEATURES.map((f, i) => (
              <div key={f.title} className={`bg-card p-6 ${i === 0 ? "md:col-span-2" : ""}`}>
                <f.icon className="h-5 w-5 text-primary" />
                <h3 className="font-display mt-4 text-xl font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">How it works</p>
        <ol className="mt-6 grid gap-6 md:grid-cols-4">
          {["Choose a brand demo or your own config", "Tap the orb and describe what you need", "Hear a recommendation drawn from the catalogue", "Review the cart, then confirm yourself"].map((s, i) => (
            <li key={s} className="border-t-2 border-foreground pt-4">
              <span className="font-display text-5xl font-extrabold text-primary/80">0{i + 1}</span>
              <p className="mt-2 font-medium">{s}</p>
            </li>
          ))}
        </ol>
        <div className="mt-14 flex flex-col items-start justify-between gap-6 rounded-3xl bg-foreground p-8 text-background md:flex-row md:items-center">
          <div>
            <h3 className="font-display text-3xl font-bold">Your mic is the search bar.</h3>
            <p className="mt-1 text-background/70">Amazon, Flipkart and Jio are simulated demos, not official integrations.</p>
          </div>
          <Link href={go} className="press inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground" data-testid="link-start-bottom">Open the assistant <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>
    </div>
  );
}
