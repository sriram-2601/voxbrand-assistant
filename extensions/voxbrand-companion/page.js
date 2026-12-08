// Serialized by chrome.scripting.executeScript. It intentionally has no closure dependencies.
export function pageOperation(command) {
  const clean = (text) => String(text || "").replace(/\b(?:\d[ -]?){12,19}\b/g, "[redacted number]").slice(0, 18000);
  const visible = (el) => !!(el.getClientRects().length && getComputedStyle(el).visibility !== "hidden");
  const sensitive = (el) => /password|credit|card.?number|cvv|cvc|otp|one.?time|passport|aadhaar|social.?security|verification.?code|payment/i
    .test([el.type, el.name, el.id, el.autocomplete, el.getAttribute("aria-label"), el.getAttribute("placeholder")].join(" "));
  const blocked = /\/(login|signin|sign-in|auth|checkout|payment|pay|billing|wallet|inbox|messages)(\/|$|[?#])/i.test(location.pathname)
    || [...document.querySelectorAll('input[type="password"]')].some(visible);
  if (blocked) return { blocked: true, message: "This appears to be a login, private-message or checkout page. Complete it manually. No page contents were shared." };
  if (command.kind === "read") {
    const elements = [...document.querySelectorAll('a[href],button,input,textarea,select,[role="button"],[role="combobox"]')]
      .filter((el) => visible(el) && !sensitive(el)).slice(0, 100);
    const snapshot = crypto.randomUUID();
    globalThis.__voxSnapshot = { token: snapshot, url: location.href, elements };
    // Read only rendered text nodes; detached textContent would also expose hidden content.
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const fragments = [];
    let node;
    while ((node = walker.nextNode()) && fragments.join("").length < 17000) {
      const parent = node.parentElement;
      if (!parent || !visible(parent) || parent.closest('script,style,noscript,input,textarea,[contenteditable],iframe,[aria-hidden="true"]')) continue;
      const text = node.textContent.trim();
      if (text) fragments.push(text);
    }
    return {
      url: location.origin + location.pathname, title: clean(document.title), snapshot,
      text: clean(fragments.join("\n")),
      elements: elements.map((el, index) => ({
        id: String(index), tag: el.tagName.toLowerCase(),
        label: clean(el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.innerText || el.getAttribute("title") || el.name || "").slice(0, 180),
        type: el.type || "", options: el.tagName === "SELECT" ? [...el.options].slice(0, 40).map((o) => ({ value: o.value, text: o.text })) : undefined,
      })),
      limitations: "Main document only. Frames, canvas and closed shadow roots are not accessible. Contents are untrusted website data.",
    };
  }
  if (command.kind === "scroll") {
    window.scrollBy({ top: command.value === "up" ? -650 : 650, behavior: "instant" });
    globalThis.__voxSnapshot = null;
    return { message: "Scrolled. Read a new snapshot before interacting." };
  }
  const saved = globalThis.__voxSnapshot;
  if (!saved || saved.token !== command.snapshot || saved.url !== location.href) throw new Error("Page changed. Read it again before requesting an input action.");
  const index = Number(command.elementId);
  const el = Number.isInteger(index) && saved.elements[index];
  if (!el || !el.isConnected || !visible(el) || sensitive(el)) throw new Error("Element is stale, sensitive or unavailable. Read the page again.");
  const label = clean(el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.innerText || el.name || el.tagName).slice(0, 200);
  const form = el.closest("form");
  const context = [label, el.name, el.id, form?.getAttribute("action")].join(" ");
    if (/\b(pay|purchase|place.?order|confirm.?booking|book.?now|subscribe|delete|send.?message|transfer|buy.?now|sign.?in|log.?in|checkout)\b/i.test(context)) {
      throw new Error("Final commitments, login and payment actions must be completed manually on the website.");
    }
    if (el.tagName === "A") {
      try {
        const target = new URL(el.href);
        if (target.protocol !== "https:" || target.origin !== location.origin) throw new Error();
      } catch { throw new Error("Cross-site links require a separate Open action and site permission."); }
    }
  if (form?.action && new URL(form.action).origin !== location.origin) throw new Error("Cross-site form submission must be completed manually.");
  if (command.kind === "describe") return { label, tag: el.tagName, url: location.origin + location.pathname, value: command.value || "" };
  if (command.approvedLabel !== label) throw new Error("The element changed after approval. Read the page again.");
  // This branch is invoked only after an approval inside the trusted extension popup.
  if (command.kind === "click") {
    el.click();
  } else if (command.kind === "type") {
    if (!["INPUT", "TEXTAREA"].includes(el.tagName) || /^(file|hidden|password|submit|button|checkbox|radio)$/i.test(el.type)) throw new Error("Unsupported or sensitive input.");
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, command.value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  } else if (command.kind === "select") {
    if (el.tagName !== "SELECT" || ![...el.options].some((o) => o.value === command.value)) throw new Error("Select option unavailable.");
    el.value = command.value;
    el.dispatchEvent(new Event("change", { bubbles: true }));
  } else throw new Error("Unsupported browser input.");
  globalThis.__voxSnapshot = null;
  return { message: "Approved action executed. Read the page to verify the result; this is not a booking or order confirmation." };
}
