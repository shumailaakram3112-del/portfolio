// ---------- Syntax highlighting (lightweight, no dependencies) ----------

function escapeHtml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const TOKEN_CLASS = {
  comment: "comment",
  string: "string",
  keyword: "keyword",
  tag: "tag",
  attrname: "attr",
  attrstring: "string",
  number: "number",
  hex: "number",
  atrule: "keyword",
  property: "property",
  func: "func",
};

const HTML_PATTERN = [
  "(?<comment><!--[\\s\\S]*?-->)",
  "(?<tag><\\/?[a-zA-Z][\\w-]*)",
  "(?<attrstring>\"[^\"]*\"|'[^']*')",
  "(?<attrname>[a-zA-Z-]+(?=\\s*=))",
].join("|");

const CSS_PATTERN = [
  "(?<comment>\\/\\*[\\s\\S]*?\\*\\/)",
  "(?<string>\"[^\"]*\"|'[^']*')",
  "(?<hex>#[0-9a-fA-F]{3,8}\\b)",
  "(?<atrule>@[a-zA-Z-]+)",
  "(?<property>[a-zA-Z-]+(?=\\s*:))",
  "(?<number>-?\\d+\\.?\\d*(?:px|em|rem|%|vh|vw|s|ms|deg)?\\b)",
].join("|");

const JS_PATTERN = [
  "(?<comment>\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/)",
  "(?<string>`(?:\\\\.|[^`\\\\])*`|\"(?:\\\\.|[^\"\\\\])*\"|'(?:\\\\.|[^'\\\\])*')",
  "(?<keyword>\\b(?:const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|class|extends|new|this|typeof|instanceof|in|of|try|catch|finally|throw|async|await|import|export|default|from|null|undefined|true|false|void|delete|yield|static|get|set|super)\\b)",
  "(?<number>\\b\\d+\\.?\\d*\\b)",
  "(?<func>\\b[a-zA-Z_$][\\w$]*(?=\\s*\\())",
].join("|");

const LANG_PATTERNS = { html: HTML_PATTERN, css: CSS_PATTERN, js: JS_PATTERN };

function highlight(code, lang) {
  const source = LANG_PATTERNS[lang];
  if (!source) return escapeHtml(code);

  const regex = new RegExp(source, "g");
  let result = "";
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(code))) {
    if (match.index > lastIndex) {
      result += escapeHtml(code.slice(lastIndex, match.index));
    }
    const entry = Object.entries(match.groups || {}).find(([, v]) => v !== undefined);
    if (entry) {
      const [type, text] = entry;
      result += `<span class="tok-${TOKEN_CLASS[type]}">${escapeHtml(text)}</span>`;
    } else {
      result += escapeHtml(match[0]);
    }
    lastIndex = regex.lastIndex;
    if (match[0] === "") regex.lastIndex += 1; // guard against zero-length matches
  }

  result += escapeHtml(code.slice(lastIndex));
  return result;
}

// ---------- Live preview ----------

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildPreviewDoc(project) {
  const htmlFile = project.files.find((f) => f.lang === "html");
  const cssFile = project.files.find((f) => f.lang === "css");
  const jsFile = project.files.find((f) => f.lang === "js");

  let doc = htmlFile.content;

  const linkRegex = new RegExp(`<link[^>]*href=["']${escapeRegex(cssFile.name)}["'][^>]*>`, "i");
  doc = doc.replace(linkRegex, `<style>\n${cssFile.content}\n</style>`);

  const scriptRegex = new RegExp(`<script[^>]*src=["']${escapeRegex(jsFile.name)}["'][^>]*></script>`, "i");
  doc = doc.replace(scriptRegex, `<script>\n${jsFile.content}\n<\/script>`);

  return doc;
}

// ---------- Card rendering ----------

const cardGrid = document.getElementById("cardGrid");

function renderCards() {
  cardGrid.innerHTML = window.PROJECTS.map(
    (p) => `
    <article class="card" tabindex="0" role="button" aria-label="View code for ${p.title}" data-id="${p.id}">
      <div class="card-icon">${p.icon}</div>
      <h2>${p.title}</h2>
      <p>${p.description}</p>
      <div class="card-actions">
        <span class="card-link">View code &rarr;</span>
        <a class="card-live-link" href="${p.liveUrl}" target="_blank" rel="noopener noreferrer">Live demo &#8599;</a>
      </div>
    </article>
  `
  ).join("");
}

renderCards();

// ---------- Modal ----------

const modalOverlay = document.getElementById("modalOverlay");
const modalIcon = document.getElementById("modalIcon");
const modalTitle = document.getElementById("modalTitle");
const modalLiveLink = document.getElementById("modalLiveLink");
const modalClose = document.getElementById("modalClose");
const modalTabs = document.getElementById("modalTabs");
const previewPane = document.getElementById("previewPane");
const previewFrame = document.getElementById("previewFrame");
const codePane = document.getElementById("codePane");
const codeFilename = document.getElementById("codeFilename");
const codeContent = document.getElementById("codeContent");
const copyCodeBtn = document.getElementById("copyCodeBtn");

let currentProject = null;
let currentTab = "preview";

function renderTabs() {
  const tabs = [{ id: "preview", label: "Preview" }, ...currentProject.files.map((f) => ({ id: f.name, label: f.name }))];

  modalTabs.innerHTML = "";
  tabs.forEach((t) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "modal-tab" + (t.id === currentTab ? " active" : "");
    btn.textContent = t.label;
    btn.addEventListener("click", () => {
      currentTab = t.id;
      renderTabs();
      renderActiveTab();
    });
    modalTabs.appendChild(btn);
  });
}

function renderActiveTab() {
  if (currentTab === "preview") {
    previewPane.classList.add("active");
    codePane.classList.remove("active");
    previewFrame.srcdoc = buildPreviewDoc(currentProject);
    return;
  }

  previewPane.classList.remove("active");
  codePane.classList.add("active");

  const file = currentProject.files.find((f) => f.name === currentTab);
  codeFilename.textContent = file.name;
  codeContent.innerHTML = highlight(file.content, file.lang);
  copyCodeBtn.textContent = "Copy";
  copyCodeBtn.classList.remove("copied");
  copyCodeBtn.dataset.raw = file.content;
}

function openModal(project) {
  currentProject = project;
  currentTab = "preview";
  modalIcon.textContent = project.icon;
  modalTitle.textContent = project.title;
  modalLiveLink.href = project.liveUrl;
  renderTabs();
  renderActiveTab();
  modalOverlay.classList.add("open");
  document.body.style.overflow = "hidden";
}

function closeModal() {
  modalOverlay.classList.remove("open");
  previewFrame.srcdoc = "";
  document.body.style.overflow = "";
  currentProject = null;
}

modalClose.addEventListener("click", closeModal);

modalOverlay.addEventListener("click", (event) => {
  if (event.target === modalOverlay) closeModal();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && modalOverlay.classList.contains("open")) closeModal();
});

copyCodeBtn.addEventListener("click", () => {
  navigator.clipboard.writeText(copyCodeBtn.dataset.raw || "").then(() => {
    copyCodeBtn.textContent = "Copied!";
    copyCodeBtn.classList.add("copied");
    setTimeout(() => {
      copyCodeBtn.textContent = "Copy";
      copyCodeBtn.classList.remove("copied");
    }, 1500);
  });
});

// ---------- Card interactions ----------

cardGrid.addEventListener("click", (event) => {
  if (event.target.closest(".card-live-link")) return;
  const card = event.target.closest(".card");
  if (!card) return;
  const project = window.PROJECTS.find((p) => p.id === card.dataset.id);
  if (project) openModal(project);
});

cardGrid.addEventListener("keydown", (event) => {
  if (event.target.closest(".card-live-link")) return;
  if (event.key !== "Enter" && event.key !== " ") return;
  const card = event.target.closest(".card");
  if (!card) return;
  event.preventDefault();
  const project = window.PROJECTS.find((p) => p.id === card.dataset.id);
  if (project) openModal(project);
});
