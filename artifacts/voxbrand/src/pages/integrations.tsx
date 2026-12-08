import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { useSearch } from "wouter";
import { Show } from "@/lib/auth-context";
import { Activity, BookOpen, Pencil, Plus, Save } from "lucide-react";
import {
  createBrand, getListBrandsQueryKey, updateBrand, useHealthCheck, useListBrands, type Brand, type BrandInput,
} from "@workspace/api-client-react";
import { errMessage, errStatus } from "@/lib/vox";
import { useVox } from "@/lib/store";
import { useToast } from "@/hooks/use-toast";
import { ErrorPanel, PageHead, SignInPrompt, SimBadge, SkeletonBlock } from "@/components/vox/bits";

const url = z.string().max(500).refine((v) => !v || /^https?:\/\/\S+$/.test(v), "Use a full http(s) URL or leave empty");
const schema = z.object({
  name: z.string().trim().min(1, "Name is required").max(60),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex like #E5482F"),
  instructions: z.string().max(3000),
  knowledgeBase: z.string().max(10000),
  catalogUrl: url,
  cartUrl: url,
  orderUrl: url,
});
type FormValues = z.infer<typeof schema>;
const EMPTY: FormValues = { name: "", color: "#E5482F", instructions: "", knowledgeBase: "", catalogUrl: "", cartUrl: "", orderUrl: "" };

export default function IntegrationsPage() {
  const q = useListBrands();
  const health = useHealthCheck();
  const search = useSearch();
  const [editing, setEditing] = useState<Brand | "new" | null>(null);

  useEffect(() => {
    const p = new URLSearchParams(search);
    if (p.get("new")) setEditing("new");
    const id = p.get("edit");
    if (id && q.data) {
      const b = q.data.find((x) => x.id === id);
      if (b) setEditing(b);
    }
  }, [search, q.data]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 md:px-8">
      <PageHead kicker="Integrations" title={<>Give any storefront <span className="font-italic-serif font-normal text-primary">a voice</span></>}>
        <button onClick={() => setEditing("new")} className="press inline-flex items-center gap-2 rounded-full bg-foreground px-5 py-2.5 text-sm font-semibold text-background" data-testid="button-new-brand"><Plus className="h-4 w-4" />New brand config</button>
      </PageHead>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          {editing && <BrandForm key={editing === "new" ? "new" : editing.id} brand={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
          {q.isLoading ? <SkeletonBlock className="h-64" /> : q.isError ? <ErrorPanel message={errMessage(q.error)} onRetry={() => q.refetch()} /> : (
            <div className="overflow-hidden rounded-3xl border bg-card">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/50 text-left font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  <tr><th className="p-4">Brand</th><th className="hidden p-4 sm:table-cell">Type</th><th className="p-4">Status</th><th className="p-4" /></tr>
                </thead>
                <tbody>
                  {q.data?.map((b) => (
                    <tr key={b.id} className="border-b last:border-0" data-testid={`row-brand-${b.id}`}>
                      <td className="p-4"><div className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: b.color }} /><span className="font-medium">{b.name}</span></div></td>
                      <td className="hidden p-4 capitalize sm:table-cell">{b.type}{b.demo ? " / demo" : ""}</td>
                      <td className="p-4"><span className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] uppercase ${b.demo ? "bg-chart-4/15 text-chart-4" : "bg-muted text-muted-foreground"}`}>{b.demo ? `${b.status} (simulated)` : b.status || "Not connected"}</span></td>
                      <td className="p-4 text-right">
                        {(
                          <button onClick={() => setEditing(b)} className="press inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs" data-testid={`button-edit-${b.id}`}><Pencil className="h-3 w-3" />Edit</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <aside className="space-y-5">
          <div className="rounded-3xl border bg-card p-5" data-testid="panel-api-status">
            <div className="flex items-center gap-2"><Activity className="h-4 w-4 text-primary" /><h3 className="font-display text-lg font-semibold">API status</h3></div>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">VoxBrand API</dt><dd className="font-mono text-xs">{health.isLoading ? "checking" : health.isError ? "unreachable" : health.data?.status ?? "unknown"}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Demo catalogues</dt><dd className="font-mono text-xs">simulated</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Custom brand URLs</dt><dd className="font-mono text-xs">Not connected</dd></div>
            </dl>
            <button onClick={() => health.refetch()} className="press mt-3 rounded-full border px-3 py-1 text-xs" data-testid="button-health-refresh">Re-check</button>
          </div>
          <div className="rounded-3xl bg-foreground p-5 text-background">
            <div className="flex items-center gap-2"><BookOpen className="h-4 w-4 text-primary" /><h3 className="font-display text-lg font-semibold">How a config works</h3></div>
            <ol className="mt-3 list-decimal space-y-2 pl-4 text-sm text-background/80">
              <li>Name and colour set how the assistant presents itself.</li>
              <li>Instructions shape tone and rules, e.g. "Always mention EMI options".</li>
              <li>The knowledge base holds policies, FAQs and product notes the assistant may quote.</li>
              <li>Catalogue, cart and order URLs are stored as metadata only. They are not called and show as Not connected.</li>
              <li>Configs are scoped to your session. Saving requires sign-in.</li>
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}

function BrandForm({ brand, onDone }: { brand: Brand | null; onDone: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { setBrandId } = useVox();
  const [err, setErr] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: brand ? { name: brand.name, color: brand.color, instructions: brand.instructions, knowledgeBase: brand.knowledgeBase, catalogUrl: brand.catalogUrl ?? "", cartUrl: brand.cartUrl ?? "", orderUrl: brand.orderUrl ?? "" } : EMPTY,
  });
  const { register, handleSubmit, watch, setValue, formState } = form;
  const color = watch("color");

  const onSubmit = async (v: FormValues) => {
    setErr(null); setNeedsAuth(false);
    const body: BrandInput = { ...v, catalogUrl: v.catalogUrl || undefined, cartUrl: v.cartUrl || undefined, orderUrl: v.orderUrl || undefined };
    try {
      const saved = brand ? await updateBrand(brand.id, body) : await createBrand(body);
      qc.invalidateQueries({ queryKey: getListBrandsQueryKey() });
      toast({ title: brand ? "Config updated" : "Brand created", description: saved.name });
      if (!brand) setBrandId(saved.id);
      onDone();
    } catch (e) {
      if (errStatus(e) === 401) setNeedsAuth(true);
      else setErr(errMessage(e));
    }
  };

  const field = "w-full rounded-xl border bg-background px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring/40";
  const label = "mb-1 block text-xs font-medium";
  const e = formState.errors;
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="rise space-y-4 rounded-3xl border-2 border-primary/30 bg-card p-5 md:p-6" data-testid="form-brand">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-bold">{brand ? `Edit ${brand.name}` : "New brand config"}</h2>
        <SimBadge label="Session scoped" />
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
        <div><label className={label}>Name</label><input {...register("name")} className={field} placeholder="Chaiwala Electronics" data-testid="input-brand-name" />{e.name && <p className="mt-1 text-xs text-destructive">{e.name.message}</p>}</div>
        <div>
          <label className={label}>Colour</label>
          <div className="flex gap-2">
            <input type="color" value={color} onChange={(ev) => setValue("color", ev.target.value, { shouldValidate: true })} className="h-10 w-12 cursor-pointer rounded-lg border bg-transparent" data-testid="input-brand-color-picker" />
            <input {...register("color")} className={field} data-testid="input-brand-color" />
          </div>
          {e.color && <p className="mt-1 text-xs text-destructive">{e.color.message}</p>}
        </div>
      </div>
      <div><label className={label}>Assistant instructions</label><textarea {...register("instructions")} rows={4} className={field} placeholder="Greet in Hinglish. Recommend at most three items. Always mention the return window." data-testid="input-brand-instructions" />{e.instructions && <p className="mt-1 text-xs text-destructive">{e.instructions.message}</p>}</div>
      <div><label className={label}>Knowledge base</label><textarea {...register("knowledgeBase")} rows={6} className={`${field} font-mono text-xs`} placeholder={"Returns: 7 days, unopened.\nCOD available under 10,000 rupees.\nStore hours: 10am to 9pm IST."} data-testid="input-brand-kb" /><p className="mt-1 text-right font-mono text-[10px] text-muted-foreground">{watch("knowledgeBase").length}/10000</p></div>
      <div className="grid gap-3 sm:grid-cols-3">
        {(["catalogUrl", "cartUrl", "orderUrl"] as const).map((k) => (
          <div key={k}><label className={label}>{k.replace("Url", " URL")} <span className="text-muted-foreground">(metadata)</span></label><input {...register(k)} className={field} placeholder="https://" data-testid={`input-brand-${k}`} />{e[k] && <p className="mt-1 text-xs text-destructive">{e[k]?.message}</p>}</div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">URLs are saved for reference only. VoxBrand does not call arbitrary external APIs; status stays Not connected.</p>
      {err && <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive" data-testid="text-brand-error">{err}</p>}
      <Show when="signed-out"><SignInPrompt action="save brand configs" /></Show>
      {needsAuth && <SignInPrompt action="save brand configs" />}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDone} className="press rounded-full border px-5 py-2 text-sm" data-testid="button-brand-cancel">Cancel</button>
        <Show when="signed-in">
          <button disabled={formState.isSubmitting} className="press inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50" data-testid="button-brand-save"><Save className="h-4 w-4" />{formState.isSubmitting ? "Saving" : "Save config"}</button>
        </Show>
        <Show when="signed-out">
          <button type="button" disabled className="rounded-full bg-muted px-5 py-2 text-sm font-semibold text-muted-foreground" data-testid="button-brand-save-locked">Sign in to save</button>
        </Show>
      </div>
    </form>
  );
}
