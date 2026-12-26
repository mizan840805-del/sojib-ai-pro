const $ = (id) => document.getElementById(id);

const API = "/api";
const STORAGE_KEY = "sojib_ai_pro_chats";

let messages = [];
let attachment = null;
let chats = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
let busy = false;

function saveChats() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
}

function renderMessage(role, content) {
  const chat = $("chat");
  const div = document.createElement("div");

  div.className = `message ${role}`;
  div.textContent = content;

  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
}

function renderHistory() {
  const list = $("historyList");
  list.replaceChildren();

  chats.forEach((item, index) => {
    const button = document.createElement("button");
    button.textContent = item.title || "নতুন চ্যাট";

    button.onclick = () => loadChat(index);
    list.appendChild(button);
  });
}

function saveCurrentChat() {
  if (!messages.length) return;

  const first = messages.find(m => m.role === "user");
  const title = first ? first.text.slice(0, 30) : "নতুন চ্যাট";

  const existing = chats.findIndex(c => c.id === currentChatId);

  const data = {
    id: currentChatId,
    title,
    messages
  };

  if (existing >= 0) {
    chats[existing] = data;
  } else {
    chats.unshift(data);
  }

  saveChats();
  renderHistory();
}

let currentChatId = Date.now().toString();

function loadChat(index) {
  const item = chats[index];
  if (!item) return;

  currentChatId = item.id;
  messages = [...item.messages];

  $("chat").replaceChildren();
  $("welcome").style.display = "none";

  messages.forEach(m => {
    renderMessage(
      m.role === "user" ? "user" : "assistant",
      m.text
    );
  });

  $("sidebar").classList.remove("open");
}

function newChat() {
  messages = [];
  attachment = null;
  currentChatId = Date.now().toString();

  $("chat").replaceChildren();
  $("welcome").style.display = "block";
  $("attachmentPreview").hidden = true;
  $("messageInput").value = "";

  $("sidebar").classList.remove("open");
}

async function checkServer() {
  const status = $("connectionStatus");

  try {
    const response = await fetch(`${API}/health`);
    const data = await response.json();

    if (data.ok && data.configured) {
      status.textContent = "● AI Ready";
      status.style.color = "#25c98a";
    } else {
      status.textContent = "● API Key Missing";
      status.style.color = "#e6a23c";
    }
  } catch {
    status.textContent = "● Server Offline";
    status.style.color = "#ed6262";
  }
}

async function sendMessage(text) {
  if (!text.trim() || busy) return;

  busy = true;
  $("sendBtn").disabled = true;

  const oldHistory = messages.map(m => ({
    role: m.role === "assistant" ? "model" : "user",
    text: m.text
  }));

  messages.push({ role: "user", text });
  $("welcome").style.display = "none";

  renderMessage("user", text);

  const selectedModel = $("modelSelect").value;

  const payload = {
    message: text,
    history: oldHistory,
    model: selectedModel
  };

  if (attachment) {
    payload.attachment = attachment;
  }

  const loading = document.createElement("div");
  loading.className = "message assistant";
  loading.textContent = "SOJIB AI উত্তর তৈরি করছে...";
  $("chat").appendChild(loading);

  try {
    const response = await fetch(`${API}/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const data = await response.json();

    loading.remove();

    if (!response.ok) {
      throw new Error(data.error || data.message || "Server error");
    }

    const answer = data.answer || "কোনো উত্তর পাওয়া যায়নি।";

    messages.push({
      role: "assistant",
      text: answer
    });

    renderMessage("assistant", answer);
    saveCurrentChat();

    attachment = null;
    $("attachmentPreview").hidden = true;

  } catch (error) {
    loading.textContent = "সমস্যা: " + error.message;
  } finally {
    busy = false;
    $("sendBtn").disabled = false;
    $("messageInput").focus();
  }
}

$("chatForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const text = $("messageInput").value.trim();

  if (!text) return;

  $("messageInput").value = "";
  await sendMessage(text);
});

$("newChatBtn").onclick = newChat;

$("menuBtn").onclick = () => {
  $("sidebar").classList.toggle("open");
};

$("closeSidebar").onclick = () => {
  $("sidebar").classList.remove("open");
};

$("themeBtn").onclick = () => {
  document.body.classList.toggle("light");

  localStorage.setItem(
    "sojib_theme",
    document.body.classList.contains("light") ? "light" : "dark"
  );
};

if (localStorage.getItem("sojib_theme") === "light") {
  document.body.classList.add("light");
}

$("modelSelect").onchange = () => {
  localStorage.setItem("sojib_model", $("modelSelect").value);
};

const savedModel = localStorage.getItem("sojib_model");

if (savedModel) {
  $("modelSelect").value = savedModel;
}

$("settingsBtn").onclick = () => {
  $("settingsModel").value = $("modelSelect").value;
  $("settingsDialog").showModal();
};

$("closeSettings").onclick = () => {
  $("settingsDialog").close();
};

$("saveSettings").onclick = () => {
  $("modelSelect").value = $("settingsModel").value;
  localStorage.setItem("sojib_model", $("modelSelect").value);
  $("settingsDialog").close();
};

$("exportBtn").onclick = () => {
  const file = new Blob(
    [JSON.stringify(messages, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(file);
  const a = document.createElement("a");

  a.href = url;
  a.download = "sojib-ai-chat.json";
  a.click();

  URL.revokeObjectURL(url);
};

$("attachBtn").onclick = () => {
  $("fileInput").click();
};

$("fileInput").onchange = async (event) => {
  const file = event.target.files[0];

  if (!file) return;

  if (file.size > 5 * 1024 * 1024) {
    alert("ফাইলের আকার ৫ MB-এর বেশি হতে পারবে না।");
    event.target.value = "";
    return;
  }

  try {
    if (file.type.startsWith("image/")) {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      attachment = {
        mimeType: file.type,
        data: base64
      };

    } else if (
      file.type.startsWith("text/") ||
      /\.(txt|md|json|js|html|css)$/i.test(file.name)
    ) {
      const content = await file.text();

      attachment = {
        text: content.slice(0, 50000)
      };

    } else {
      alert("এই ফাইলের ধরন এখন সমর্থিত নয়। ছবি অথবা Text ফাইল ব্যবহার করো।");
      return;
    }

    $("attachmentName").textContent = file.name;
    $("attachmentPreview").hidden = false;

  } catch {
    alert("ফাইল পড়তে সমস্যা হয়েছে।");
  }
};

$("removeAttachment").onclick = () => {
  attachment = null;
  $("attachmentPreview").hidden = true;
  $("fileInput").value = "";
};

document.querySelectorAll(".suggestion").forEach(button => {
  button.onclick = () => {
    sendMessage(button.dataset.prompt);
  };
});

$("voiceBtn").onclick = () => {
  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    alert("এই ব্রাউজারে Voice Input সমর্থিত নয়।");
    return;
  }

  const recognition = new SpeechRecognition();

  recognition.lang = "bn-BD";
  recognition.onresult = (event) => {
    $("messageInput").value =
      event.results[0][0].transcript;
  };

  recognition.start();
};

$("messageInput").addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    $("chatForm").requestSubmit();
  }
});

renderHistory();
checkServer();
