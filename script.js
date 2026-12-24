const cfg = window.FLY_CONFIG || {};
const ready = cfg.SUPABASE_URL?.startsWith("https://") && cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_ANON_KEY.startsWith("COLLE_");
const client = ready ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
const $ = id => document.getElementById(id);
let session = null;
let previewUrls = [];

const safe = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => new Intl.NumberFormat("fr-FR").format(n) + " GNF";

function normalizePhotos(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.flatMap(item => normalizePhotos(item));
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed.flatMap(item => normalizePhotos(item));
      } catch (_) {}
      if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
        return trimmed.slice(1, -1).split(",").map(u => u.replace(/^"+|"+$/g, "").trim()).filter(Boolean);
      }
    }
    if (trimmed.includes(",")) {
      return trimmed.split(",").map(u => u.trim()).filter(Boolean);
    }
    return [trimmed];
  }
  return [];
}

function clearPreviews() {
  previewUrls.forEach(u => URL.revokeObjectURL(u));
  previewUrls = [];
  if ($("photoPreview")) $("photoPreview").innerHTML = "";
}

function renderPreviews(files) {
  clearPreviews();
  if (!$("photoPreview")) return;
  const list = [...files];
  if (list.length > 6) {
    alert("Maximum 6 photos autorisées. Seules les 6 premières seront conservées.");
  }
  const selected = list.slice(0, 6);
  $("photoPreview").innerHTML = selected.map(file => {
    const url = URL.createObjectURL(file);
    previewUrls.push(url);
    return `<img src="${safe(url)}" alt="${safe(file.name)}">`;
  }).join("");
}

function renderGallery(photos, title) {
  const list = normalizePhotos(photos);
  if (!list.length) return "";
  if (list.length === 1) {
    return `<div class="gallery"><div class="gallery-track"><div class="gallery-slide"><img src="${safe(list[0])}" alt="${safe(title)}"></div></div></div>`;
  }
  const slides = list.map((url, i) => `<div class="gallery-slide"><img src="${safe(url)}" alt="${safe(title)} — photo ${i + 1}"></div>`).join("");
  const dots = list.map((_, i) => `<button type="button" class="gallery-dot ${i === 0 ? "active" : ""}" data-index="${i}" aria-label="Photo ${i + 1}"></button>`).join("");
  const thumbs = list.map((url, i) => `<button type="button" class="gallery-thumb ${i === 0 ? "active" : ""}" data-index="${i}" aria-label="Aperçu photo ${i + 1}"><img src="${safe(url)}" alt="${safe(title)} miniature ${i + 1}"></button>`).join("");
  return `<div class="gallery" data-count="${list.length}" data-index="0">
    <div class="gallery-track">${slides}</div>
    <button type="button" class="gallery-btn prev" aria-label="Photo précédente">‹</button>
    <button type="button" class="gallery-btn next" aria-label="Photo suivante">›</button>
    <span class="gallery-count">1 / ${list.length}</span>
    <div class="gallery-dots">${dots}</div>
    <div class="gallery-thumbs">${thumbs}</div>
  </div>`;
}

function syncGalleryUI(gallery, nextIndex) {
  const count = Number(gallery.dataset.count || 1);
  const clamped = ((nextIndex % count) + count) % count;
  const counter = gallery.querySelector(".gallery-count");
  const dots = [...gallery.querySelectorAll(".gallery-dot")];
  const thumbs = [...gallery.querySelectorAll(".gallery-thumb")];
  gallery.dataset.index = String(clamped);
  if (counter) counter.textContent = `${clamped + 1} / ${count}`;
  dots.forEach((d, i) => d.classList.toggle("active", i === clamped));
  thumbs.forEach((t, i) => t.classList.toggle("active", i === clamped));
  return clamped;
}

function setGalleryIndex(gallery, index) {
  const count = Number(gallery.dataset.count || 1);
  const nextIndex = ((index % count) + count) % count;
  const track = gallery.querySelector(".gallery-track");
  syncGalleryUI(gallery, nextIndex);
  if (track) track.scrollTo({ left: nextIndex * track.clientWidth, behavior: "smooth" });
}

async function loadListings() {
  if (!client) {
    $("cards").innerHTML = "<p>La connexion à la base de données doit encore être configurée.</p>";
    return;
  }
  const { data, error } = await client.from("properties").select("*").eq("published", true).order("created_at", { ascending: false });
  if (error) {
    $("cards").textContent = "Impossible de charger les annonces pour le moment.";
    return;
  }
  const term = $("search").value.toLowerCase(), type = $("typeFilter").value;
  const list = (data || []).filter(p => (!type || p.type === type) && (`${p.city} ${p.district} ${p.title}`.toLowerCase().includes(term)));
  $("cards").innerHTML = list.length ? list.map(p => `<article class="card">${renderGallery(p.photos, p.title)}<div class="body"><span class="eyebrow">${safe(p.type)}</span><h3>${safe(p.title)}</h3><div class="price">${money(p.price_gnf)}</div><p class="meta">${safe(p.city)} · ${safe(p.district)} · ${safe(p.area)}</p><p class="desc">${safe(p.description)}</p><p class="meta"><b>Documents :</b> ${safe(p.documents_info || "À vérifier auprès des professionnels compétents.")}</p><a class="gold" target="_blank" href="https://wa.me/224613980852?text=${encodeURIComponent("Bonjour FLY IMMO, je souhaite des informations sur " + p.title)}">Demander une visite ↗</a></div></article>`).join("") : "<p>Aucun bien publié pour le moment.</p>";

  document.querySelectorAll(".gallery").forEach(gallery => {
    const prev = gallery.querySelector(".gallery-btn.prev");
    const next = gallery.querySelector(".gallery-btn.next");
    const track = gallery.querySelector(".gallery-track");
    if (prev) prev.onclick = () => setGalleryIndex(gallery, Number(gallery.dataset.index || 0) - 1);
    if (next) next.onclick = () => setGalleryIndex(gallery, Number(gallery.dataset.index || 0) + 1);
    gallery.querySelectorAll(".gallery-dot, .gallery-thumb").forEach(btn => {
      btn.onclick = () => setGalleryIndex(gallery, Number(btn.dataset.index || 0));
    });
    if (track) {
      let scrollTimer = null;
      track.onscroll = () => {
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(() => {
          if (!track.clientWidth) return;
          const idx = Math.round(track.scrollLeft / track.clientWidth);
          syncGalleryUI(gallery, idx);
        }, 60);
      };
    }
  });
}

async function refreshAdmin() {
  const { data, error } = await client.from("properties").select("id,title,type,price_gnf,published,photos").order("created_at", { ascending: false });
  $("manage").innerHTML = error ? "Erreur de chargement" : (data || []).map(p => {
    const nb = normalizePhotos(p.photos).length;
    return `<div class="row"><span><b>${safe(p.title)}</b><br>${safe(p.type)} · ${money(p.price_gnf)} · ${nb} photo(s) · ${p.published ? "En ligne" : "Masqué"}</span><button data-delete="${p.id}">Supprimer</button></div>`;
  }).join("") || "Aucune annonce.";
}

$("openAdmin").onclick = () => {
  $("modal").classList.remove("hidden");
  $("authMsg").textContent = ready ? "" : "Configuration Supabase manquante : suis le guide LISEZ-MOI.";
};
$("close").onclick = () => $("modal").classList.add("hidden");
$("pPhotos").onchange = e => renderPreviews(e.target.files);

$("loginBtn").onclick = async () => {
  if (!client) {
    $("authMsg").textContent = "Configure d'abord config.js avec l'URL et la clé publique Supabase.";
    return;
  }
  const { data, error } = await client.auth.signInWithPassword({ email: $("email").value, password: $("password").value });
  if (error) {
    $("authMsg").textContent = "Connexion refusée. Vérifie l'adresse et le mot de passe.";
    return;
  }
  session = data.session;
  $("login").classList.add("hidden");
  $("admin").classList.remove("hidden");
  await refreshAdmin();
};

$("logout").onclick = async () => {
  await client.auth.signOut();
  session = null;
  clearPreviews();
  $("admin").classList.add("hidden");
  $("login").classList.remove("hidden");
};

$("propertyForm").onsubmit = async e => {
  e.preventDefault();
  if (!client || !session) return alert("Connecte-toi d'abord.");
  const rawFiles = [...$("pPhotos").files];
  if (rawFiles.length > 6) {
    alert("Tu as sélectionné plus de 6 photos : seules les 6 premières seront envoyées.");
  }
  const files = rawFiles.slice(0, 6);
  const urls = [];

  for (const file of files) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) continue;
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${session.user.id}/${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await client.storage.from("property-photos").upload(path, file, { upsert: false, contentType: file.type });
    if (uploadError) return alert("Échec de l'envoi d'une photo : " + uploadError.message);
    const { data: pub } = client.storage.from("property-photos").getPublicUrl(path);
    urls.push(pub.publicUrl);
  }

  const row = {
    owner_id: session.user.id,
    type: $("pType").value,
    title: $("pTitle").value.trim(),
    price_gnf: Number($("pPrice").value),
    area: $("pArea").value.trim(),
    city: $("pCity").value.trim(),
    district: $("pDistrict").value.trim(),
    description: $("pDescription").value.trim(),
    documents_info: $("pDocs").value.trim(),
    photos: urls,
    published: true
  };

  const { error: insertError } = await client.from("properties").insert(row);
  if (insertError) {
    alert("Publication impossible : " + insertError.message);
    return;
  }
  e.target.reset();
  clearPreviews();
  alert(`Annonce publiée avec ${urls.length} photo(s).`);
  await refreshAdmin();
  await loadListings();
};

$("manage").onclick = async e => {
  const id = e.target.dataset.delete;
  if (!id) return;
  if (!confirm("Supprimer cette annonce ?")) return;
  const { error } = await client.from("properties").delete().eq("id", id);
  if (error) alert("Suppression refusée.");
  await refreshAdmin();
  await loadListings();
};

$("search").oninput = loadListings;
$("typeFilter").onchange = loadListings;
$("year").textContent = new Date().getFullYear();
loadListings();
