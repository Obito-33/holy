"use strict";

const API = "https://bible.helloao.org/api";
const $ = (id) => document.getElementById(id);
const els = {
  language: $("languageSelect"), translation: $("translationSelect"),
  book: $("bookSelect"), chapter: $("chapterSelect"),
  name: $("visitorName"), date: $("verseDate"), getVerse: $("getVerseBtn"),
  status: $("sourceStatus"), dailyResult: $("dailyResult"),
  greeting: $("greetingText"), verse: $("verseText"), reference: $("verseReference"),
  dailyListen: $("dailyListenBtn"), dailyExplain: $("dailyExplainBtn"),
  dailyExplanation: $("dailyExplanation"), readerStatus: $("readerStatus"),
  chapterContent: $("chapterContent"), readListen: $("readListenBtn"),
  stopListen: $("stopListenBtn"), effects: $("effectsLayer")
};

let translations = [];
let books = [];
let currentVerses = [];
let dailyVerseText = "";
let speechChunks = [];
let speechIndex = 0;
let explanationMode = "modern";
let readerRequestVersion = 0;
let dailyRequestVersion = 0;

const today = new Date();
els.date.value = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,"0")}-${String(today.getDate()).padStart(2,"0")}`;

function setStatus(node, message, isError = false) {
  node.textContent = message;
  node.style.color = isError ? "#b45d50" : "";
}
async function fetchJSON(url) {
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`Bible library returned ${response.status}`);
  return response.json();
}
function languageLabel(item) {
  return item.languageName || item.languageEnglishName || item.language || "Other";
}
function uniqueLanguages(list) {
  return [...new Set(list.map(languageLabel))].sort((a,b) => a.localeCompare(b));
}
function translationName(t) {
  return `${t.name || t.englishName || t.id} (${t.id})`;
}
function setOptions(select, items, labelFn, placeholder) {
  select.replaceChildren(new Option(placeholder, ""));
  items.forEach(item => select.add(new Option(labelFn(item), item.id)));
}
function selectedTranslation() {
  return translations.find(t => t.id === els.translation.value);
}
function translationsForLanguage() {
  const lang = els.language.value;
  return translations.filter(t => !lang || languageLabel(t) === lang);
}
async function loadLibrary() {
  setStatus(els.status, "Loading available Bible translations…");
  try {
    const data = await fetchJSON(`${API}/available_translations.json`);
    translations = Array.isArray(data.translations) ? data.translations : [];
    if (!translations.length) throw new Error("No translations were returned by the Bible library.");
    const languages = uniqueLanguages(translations);
    els.language.replaceChildren(new Option("All available languages", ""));
    languages.forEach(lang => els.language.add(new Option(lang, lang)));
    const preferred = translations.find(t => t.language === "eng") || translations[0];
    els.language.value = languageLabel(preferred);
    populateTranslations(preferred.id);
    await loadBooks();
    setStatus(els.status, `${translations.length.toLocaleString()} Bible translations are available. Choose your language above.`);
  } catch (error) {
    setStatus(els.status, `Could not load the Bible library. Check your internet connection and try again. (${error.message})`, true);
    els.translation.replaceChildren(new Option("Bible library unavailable", ""));
  }
}
function populateTranslations(preferredId) {
  const list = translationsForLanguage();
  setOptions(els.translation, list, translationName, "Choose a translation");
  const preferred = list.find(t => t.id === preferredId) || list[0];
  if (preferred) els.translation.value = preferred.id;
}
async function loadBooks() {
  const translation = els.translation.value;
  if (!translation) return;
  const version = ++readerRequestVersion;
  els.book.disabled = true;
  els.chapter.disabled = true;
  setStatus(els.readerStatus, "Loading books…");
  try {
    const data = await fetchJSON(`${API}/${encodeURIComponent(translation)}/books.json`);
    if (version !== readerRequestVersion) return;
    books = data.books || [];
    setOptions(els.book, books, b => b.name || b.commonName || b.id, "Choose a book");
    els.book.disabled = false;
    setStatus(els.readerStatus, `${books.length} books loaded. Choose a book and chapter.`);
  } catch (error) {
    setStatus(els.readerStatus, `Could not load books for this translation. ${error.message}`, true);
  }
}
async function loadChapter() {
  const translation = els.translation.value;
  const book = books.find(b => b.id === els.book.value);
  const chapterNumber = Number(els.chapter.value);
  if (!translation || !book || !chapterNumber) return;
  const version = ++readerRequestVersion;
  els.chapterContent.replaceChildren();
  setStatus(els.readerStatus, "Opening chapter…");
  try {
    const data = await fetchJSON(`${API}/${encodeURIComponent(translation)}/${encodeURIComponent(book.id)}/${chapterNumber}.simple.json`);
    if (version !== readerRequestVersion) return;
    currentVerses = (data.chapter?.content || []).filter(item => item.type === "verse").map(v => ({
      number: v.number, text: v.text || ""
    }));
    renderChapter(currentVerses);
    setStatus(els.readerStatus, `${book.name || book.commonName} ${chapterNumber} · ${currentVerses.length} verses`);
  } catch (error) {
    setStatus(els.readerStatus, `This chapter could not be loaded. Check whether it exists in this translation. ${error.message}`, true);
  }
}
function makeExplanation(text, mode) {
  // This is a reading aid, not a verse-by-verse scholarly commentary or a new Bible translation.
  if (mode === "traditional") {
    return "Traditional reflection: Read these words slowly and consider their original setting, the people being addressed, and the faith lesson they communicate. Compare the passage with its surrounding verses.";
  }
  return "Modern reflection: In simple everyday words, pause and ask what this passage can teach you today, how it speaks to your current situation, and one practical way you can live out its message.";
}
function renderChapter(verses) {
  els.chapterContent.replaceChildren();
  if (!verses.length) {
    els.chapterContent.textContent = "No verse text was found for this chapter.";
    return;
  }
  verses.forEach(v => {
    const line = document.createElement("p");
    line.className = "verse-line";
    const number = document.createElement("sup");
    number.textContent = v.number;
    line.append(number, document.createTextNode(v.text));
    els.chapterContent.append(line);
    if (explanationMode === "modern" || explanationMode === "traditional" || explanationMode === "both") {
      const note = document.createElement("div");
      note.className = "verse-explain";
      if (explanationMode === "both") {
        note.textContent = `Modern: ${makeExplanation(v.text, "modern")} Traditional: ${makeExplanation(v.text, "traditional")}`;
      } else {
        note.textContent = makeExplanation(v.text, explanationMode);
      }
      els.chapterContent.append(note);
    }
  });
}
function hashString(value) {
  let hash = 2166136261;
  for (let i=0; i<value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return hash >>> 0;
}
async function getDailyVerse() {
  if (!els.translation.value) {
    setStatus(els.status, "Please wait until the Bible translations finish loading.", true);
    return;
  }
  const name = els.name.value.trim();
  const date = els.date.value;
  if (!date) {
    setStatus(els.status, "Please choose a date.", true);
    return;
  }
  const version = ++dailyRequestVersion;
  setStatus(els.status, "Finding a verse for you…");
  els.dailyResult.hidden = true;
  try {
    const translation = els.translation.value;
    const data = await fetchJSON(`${API}/${encodeURIComponent(translation)}/books.json`);
    const availableBooks = (data.books || []).filter(b => b.numberOfChapters > 0 && !b.isApocryphal);
    if (!availableBooks.length) throw new Error("No readable books found.");
    const seed = hashString(`${name.toLowerCase()}|${date}|${translation}`);
    const book = availableBooks[seed % availableBooks.length];
    const chapterNumber = (Math.floor(seed / 97) % book.numberOfChapters) + 1;
    const chapterData = await fetchJSON(`${API}/${encodeURIComponent(translation)}/${encodeURIComponent(book.id)}/${chapterNumber}.simple.json`);
    if (version !== dailyRequestVersion) return;
    const verses = (chapterData.chapter?.content || []).filter(v => v.type === "verse" && v.text);
    if (!verses.length) throw new Error("No verse text found.");
    const verse = verses[Math.floor(seed / 7919) % verses.length];
    dailyVerseText = verse.text;
    els.greeting.textContent = name ? `A peaceful day to you, ${name}.` : "A peaceful moment for you.";
    els.verse.textContent = `“${verse.text}”`;
    els.reference.textContent = `${book.name || book.commonName} ${chapterNumber}:${verse.number} · ${translation}`;
    els.dailyExplanation.hidden = true;
    els.dailyResult.hidden = false;
    setStatus(els.status, "Your daily verse is ready.");
  } catch (error) {
    setStatus(els.status, `Could not get a verse. Please try another translation. ${error.message}`, true);
  }
}
function speak(text) {
  if (!("speechSynthesis" in window)) {
    alert("Text-to-speech is not supported in this browser. Try Chrome on your device.");
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const lang = selectedTranslation()?.language;
  if (lang) utterance.lang = lang;
  utterance.rate = 0.88;
  window.speechSynthesis.speak(utterance);
}
function stopSpeech() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}
els.language.addEventListener("change", () => {
  const previous = els.translation.value;
  populateTranslations(previous);
  loadBooks();
  els.dailyResult.hidden = true;
});
els.translation.addEventListener("change", () => {
  loadBooks();
  els.dailyResult.hidden = true;
});
els.book.addEventListener("change", () => {
  const book = books.find(b => b.id === els.book.value);
  els.chapter.replaceChildren(new Option("Choose a chapter", ""));
  if (book) {
    for (let i = book.firstChapterNumber; i <= book.lastChapterNumber; i++) {
      els.chapter.add(new Option(`Chapter ${i}`, String(i)));
    }
    els.chapter.disabled = false;
  } else {
    els.chapter.disabled = true;
  }
  els.chapterContent.innerHTML = '<div class="empty-state"><span>✝</span><p>Choose a chapter to begin reading.</p></div>';
});
els.chapter.addEventListener("change", loadChapter);
els.getVerse.addEventListener("click", getDailyVerse);
els.dailyListen.addEventListener("click", () => speak(dailyVerseText));
els.dailyExplain.addEventListener("click", () => {
  els.dailyExplanation.hidden = !els.dailyExplanation.hidden;
  if (!els.dailyExplanation.hidden) {
    els.dailyExplanation.textContent = `Modern explanation: ${makeExplanation(dailyVerseText, "modern")} Traditional explanation: ${makeExplanation(dailyVerseText, "traditional")}`;
  }
});
document.querySelectorAll(".mode-button").forEach(button => button.addEventListener("click", () => {
  explanationMode = button.dataset.mode;
  document.querySelectorAll(".mode-button").forEach(b => b.classList.toggle("active", b === button));
  if (currentVerses.length) renderChapter(currentVerses);
}));
els.readListen.addEventListener("click", () => {
  if (!currentVerses.length) {
    setStatus(els.readerStatus, "Open a Bible chapter first.", true);
    return;
  }
  speak(currentVerses.map(v => v.text).join(" "));
});
els.stopListen.addEventListener("click", stopSpeech);

// Gentle touch effects: small bubbles, flowers and light sparkles.
const symbols = ["○", "◦", "✿", "❀", "✧", "♡"];
function releaseEffect(x, y) {
  const item = document.createElement("span");
  item.className = "effect";
  item.textContent = symbols[Math.floor(Math.random() * symbols.length)];
  item.style.left = `${x}px`;
  item.style.top = `${y}px`;
  item.style.color = ["#a8bda7", "#c8a7a0", "#c4a66f", "#9eb6c2"][Math.floor(Math.random()*4)];
  els.effects.append(item);
  item.addEventListener("animationend", () => item.remove(), { once: true });
}
document.addEventListener("pointerdown", event => {
  if (event.target.closest("button, a, input, select, label")) return;
  releaseEffect(event.clientX, event.clientY);
});
loadLibrary();
