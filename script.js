// ============================================
//  حروفي - Multi-École avec Admin par École
// ============================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getFirestore, doc, getDoc, setDoc, deleteDoc, collection, getDocs, addDoc, updateDoc, deleteField } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { getAuth, signInAnonymously, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

const firebaseConfig = {
    apiKey: "AIzaSyAqAf5DBg6MudvVcajvWM514OYHp9IGPL8",
    authDomain: "hourouf-app.firebaseapp.com",
    projectId: "hourouf-app",
    storageBucket: "hourouf-app.firebasestorage.app",
    messagingSenderId: "570289093218",
    appId: "1:570289093218:web:8b6cb0ef26ddecbf6baf3b"
};
const app = initializeApp(firebaseConfig);
const db  = getFirestore(app);
const auth = getAuth(app);

// ============================================================
// 🔒 SÉCURITÉ — Niveau 1 : connexion anonyme Firebase obligatoire
// ============================================================
// Chaque visiteur (élève, parent, prof, directeur) reçoit automatiquement une identité
// Firebase anonyme, invisible pour lui, sans rien à taper. Combinée aux règles Firestore
// (qui exigent request.auth != null), cela bloque les robots/scripts qui tenteraient de lire
// ou écrire directement dans la base de données sans jamais passer par cette page.
// ⚠️ Ce n'est PAS une authentification "par rôle" : ça ne remplace pas la vérification des mots
// de passe déjà en place, ça ajoute juste une porte fermée aux visiteurs qui ne sont pas de vraies
// pages de l'appli.
let authReadyResolve;
const authReady = new Promise(resolve => { authReadyResolve = resolve; });
onAuthStateChanged(auth, user => {
    if (user) authReadyResolve();
    else signInAnonymously(auth).catch(err => console.error("Connexion anonyme échouée :", err));
});

// 🔐 Le Super Admin se connecte avec un vrai compte Firebase (Authentication › Users) : aucun mot de passe dans ce fichier.

// ✅ PRONONCIATION ARABE
// ✅ speakArabic : utilise les MP3 existants, fallback sur synthèse vocale
window.speakArabic = (text) => {
    if (!text || !text.trim()) return;
    // Chercher la lettre correspondante dans le tableau lettres
    const clean = text.trim().replace(/[ً-ٰٟ]/g, "");
    const found = lettres.find(l => l.l === clean || l.mot === clean || l.mot.startsWith(clean));
    if (found && found.son) {
        // Utiliser le MP3 existant
        const audio = new Audio(found.son);
        audio.play().catch(() => {
            // Fallback synthèse vocale si MP3 échoue
            trySpeechSynthesis(text);
        });
    } else {
        // Pas de MP3 trouvé → synthèse vocale
        trySpeechSynthesis(text);
    }
};

// Choisit la meilleure voix arabe disponible : d'abord les voix « naturelles » (Edge, Windows 11),
// puis Google / Microsoft, puis n'importe quelle voix arabe
function arabicVoices() {
    return (window.speechSynthesis?.getVoices() || []).filter(v => v.lang && v.lang.toLowerCase().startsWith("ar"));
}
function savedVoiceName() { try { return localStorage.getItem("hourouf_voice") || ""; } catch (e) { return ""; } }
function voiceLabel(v) {
    return v.name.replace(/^Microsoft\s+/i, "").replace(/\s*Online\s*\(Natural\)/i, "").replace(/^Google\s+/i, "Google ");
}
function bestArabicVoice() {
    const voices = arabicVoices();
    const chosen = voices.find(v => v.name === savedVoiceName());
    if (chosen) return chosen; // la voix choisie par l'utilisateur passe en premier
    const score = v => (/natural|online|neural/i.test(v.name) ? 3 : 0) + (/google|microsoft/i.test(v.name) ? 1 : 0)
                     + (/sa|eg/i.test(v.lang.slice(3)) ? 1 : 0);
    return voices.sort((a, b) => score(b) - score(a))[0] || null;
}
// Les voix arrivent parfois après le chargement de la page : on les « réveille » une fois
try {
    window.speechSynthesis?.getVoices();
    if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = () => {
        // Les voix sont arrivées : on met à jour la liste des voix du mot formé
        if (typeof hkSeries !== "undefined" && hkSeries.letters === "compose" && !hkSeries.playing && !hkSeries.paused
            && document.getElementById("harakat-series")) renderHarakatSeries();
    };
} catch (e) {}
function trySpeechSynthesis(text) {
    try {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(text.trim());
        utt.lang = "ar-SA";
        utt.rate = 0.75;
        const arabicVoice = bestArabicVoice();
        if (arabicVoice) { utt.voice = arabicVoice; utt.lang = arabicVoice.lang; }
        window.speechSynthesis.speak(utt);
    } catch(e) { console.warn("speakArabic error:", e); }
}

// For each letter with 3 forms, we have 3 words showing début/milieu/fin
// formesMots: for each letter, 3 words [début, milieu, fin]
// and formes with correct vowels matching each word
// Couleurs pédagogiques par position
const POS_COLORS = {
    0: { border: "#27ae60", bg: "#eafaf1", label: "أول",  labelFr: "Début",   emoji: "🟢" }, // vert
    1: { border: "#e67e22", bg: "#fef5e7", label: "وسط",  labelFr: "Milieu",  emoji: "🟠" }, // orange
    2: { border: "#8e44ad", bg: "#f5eef8", label: "آخر مربوط", labelFr: "Fin liée", emoji: "🟣" }, // violet
    3: { border: "#2980b9", bg: "#eaf4fb", label: "آخر مطلق", labelFr: "Fin libre", emoji: "🔵" }, // bleu
};

// Correspondance lettre arabe -> nom de fichier PNG (généré par generateur_formes.html)
const LETTER_NOM_MAP = {
    "ب":"ba", "ت":"ta", "ث":"tha", "ج":"jim", "ح":"ha", "خ":"kha",
    "س":"sin", "ش":"shin", "ص":"sad", "ض":"dad", "ط":"ta2", "ع":"ain",
    "غ":"ghain", "ف":"fa", "ق":"qaf", "ك":"kaf", "ل":"lam", "م":"mim",
    "ن":"noun", "هـ":"ha2", "ي":"ya",
    "ا":"alif", "د":"dal", "ذ":"dhal", "ر":"ra", "ز":"za", "و":"waw"
};

const formesMots = {
    // 4 positions : début | médiane | fin liée | fin libre
    // fin liée   = lettre précédente CONNECTANTE (ب ت ث ج ح خ س ش ص ض ط ع غ ف ق ك ل م ن هـ ي)
    // fin libre  = lettre précédente NON-CONNECTANTE (ا د ذ ر ز و)
    "ب": { mots:["بَيْت",    "نَبِيل",   "تَعَب",   "بَاب"],     formes:["بَـ",  "ـبِـ", "ـبْ",  "بْ"]  }, // تَعَب: ع-ب ✅ | باب: ا-ب ✅
    "ت": { mots:["تِين",     "نَتِيج",   "بَيْت",   "تُوت"],     formes:["تِـ",  "ـتِـ", "ـتْ",  "تْ"]  }, // بيت: ي-ت ✅ | توت: و-ت ✅
    "ث": { mots:["ثَوْر",    "مَثِيل",   "لَيْث",   "تُرَاث"]  ,    formes:["ثَـ",  "ـثِـ", "ـثْ",  "ثْ"]  }, // ليث: ي-ث (fin liée) ✅ | وراث: و-ث (fin libre, و non-connectant) ✅
    "ج": { mots:["جَمَل",    "نَجِيب",   "نَهَج",   "تَاج"],     formes:["جَـ",  "ـجِـ", "ـجْ",  "جْ"]  }, // نهج: ه-ج ✅ | تاج: ا-ج ✅
    "ح": { mots:["حِمَار",   "نَحِيف",   "نَجَح",   "رَاح"],     formes:["حِـ",  "ـحِـ", "ـح",   "ح"]   }, // نجح: ج-ح ✅ | راح: ا-ح ✅
    "خ": { mots:["خُبْز",    "نَخِيل",   "نَخْل",   "مُنَاخ"] ,    formes:["خُـ",  "ـخِـ", "ـخ",   "خ"]   }, // مناخ: ا-خ (fin libre, ا non-connectante) ✅
    "س": { mots:["سَمَك",    "نَسِيم",   "شَمْس",   "رَأْس"],    formes:["سَـ",  "ـسِـ", "ـسْ",  "سْ"]  }, // شمس: م-س ✅ | رأس: أ-س ✅
    "ش": { mots:["شَجَر",    "نَشِيط",   "عَيْش",   "فَرَاش"] ,    formes:["شَـ",  "ـشِـ", "ـشْ",  "شْ"]  }, // عيش: ي-ش ✅ | جيش: ي-ش ✅
    "ص": { mots:["صَابُون",  "نَصِيب",   "قَفَص",   "رَصَاص"] ,     formes:["صَـ",  "ـصِـ", "ـصْ",  "صْ"]  }, // قفص: ف-ص ✅ | نص: (ن-ص) ✅
    "ض": { mots:["ضِفْدَع",  "نَضِيج",   "بَعْض",   "فَرْض"],    formes:["ضِـ",  "ـضِـ", "ـضْ",  "ضْ"]  }, // بعض: ع-ض ✅ | فرض: ر-ض ✅
    "ط": { mots:["طَبِيب",   "نَطِيح",   "خَطّ",    "شَرْط"],    formes:["طَـ",  "ـطِـ", "ـطّ",  "طْ"]  }, // خط: خ-ط ✅ | شرط: ر-ط ✅
    "ظ": { mots:["ظَرْف",    "نَظِيف",   "حَظّ",    "حِفَاظ"],   formes:["ظَـ",  "ـظِـ", "ـظّ",  "ظْ"]  }, // حظ: ح-ظ ✅ | حفاظ: ا-ظ ✅
    "ع": { mots:["عَيْن",    "نَعِيم",   "رَبِيع",  "ذِرَاع"],   formes:["عَـ",  "ـعِـ", "ـعْ",  "عْ"]  }, // ربيع: ي-ع ✅ | ذراع: ا-ع ✅
    "غ": { mots:["غُرْفَة",  "نَغِيم",   "مَبْلَغ", "فَرَاغ"],   formes:["غُـ",  "ـغِـ", "ـغْ",  "غْ"]  }, // مبلغ: ل-غ ✅ | فراغ: ا-غ ✅
    "ف": { mots:["فَرَس",    "نَفِيس",   "صَفّ",    "زَوْف"],    formes:["فَـ",  "ـفِـ", "ـفْ",  "فْ"]  }, // صف: ص-ف ✅ | زوف: و-ف ✅
    "ق": { mots:["قَلَم",    "نَقِيب",   "طَرِيق",  "سَوْق"],    formes:["قَـ",  "ـقِـ", "ـقْ",  "قْ"]  }, // طريق: ي-ق ✅ | سوق: و-ق ✅
    "ك": { mots:["كَلْب",    "نَكِيل",   "سَمَك",   "شَوْك"],    formes:["كَـ",  "ـكِـ", "ـكْ",  "كْ"]  }, // سمك: م-ك ✅ | شوك: و-ك ✅
    "ل": { mots:["لَبَن",    "نَلِيق",   "جَبَل",   "وِصَال"] ,    formes:["لَـ",  "ـلِـ", "ـلْ",  "لْ"]  }, // جبل: ب-ل ✅ | أصل: ص-ل ✅
    "م": { mots:["مَاء",     "نَمِيم",   "قَلَم",   "نَوْم"],    formes:["مَـ",  "ـمِـ", "ـمْ",  "مْ"]  }, // قلم: ل-م ✅ | نوم: و-م ✅
    "ن": { mots:["نَجْمَة",  "مَنِيع",   "سِنّ",    "أَذَان"] ,    formes:["نَـ",  "ـنِـ", "ـنّ",  "نْ"]  }, // سن: س-ن ✅ | زين: ي-ن ✅
    "هـ":{ mots:["هِلَال",   "مَهِيب",   "وَجْه",   "نَزْه"],    formes:["هِـ",  "ـهِـ", "ـهْ",  "هْ"]  }, // وجه: ج-ه ✅ | نزه: ز-ه ✅
    "ي": { mots:["يَمِين",   "نَبِيل",   "كُرْسِي", "وَادِي"],   formes:["يَـ",  "ـيِـ", "ـيْ",  "يْ"]  }, // كرسي: س-ي (fin liée) ✅ | وادي: د-ي (fin libre) ✅
    // Lettres non-connectantes : 2 formes réelles (début libre | fin)
    "ا": { mots:["أَسَد",    "سَاق",     "سَمَا",   "سَمَا"],    formes:["أَ",   "ـا",   "ـا",   "ا"]   },
    "د": { mots:["دُبّ",     "وَلَد",    "وَلَد",   "جَهَاد"],   formes:["دُ",   "ـد",   "ـد",   "دْ"]  },
    "ذ": { mots:["ذِئْب",    "أُذُن",    "أُذُن",   "نَبَذ"],    formes:["ذِ",   "ـذُ",  "ـذُ",  "ذْ"]  },
    "ر": { mots:["رُمَّان",  "شَرَف",    "نَهَر",   "مِحْوَر"] ,    formes:["ر",   "ـر",   "ـر",   "ر"]  },
    "ز": { mots:["زَرَافَة", "مِيزَان",  "خَبَز",   "خَبَاز"] ,    formes:["ز",   "ـز",   "ـز",   "ز"]  },
    "و": { mots:["وَرْدَة",  "لَوْن",    "دَلْو",   "دَلْو"],    formes:["و",   "ـو",   "ـو",   "و"]  },
};

const lettres = [
    { l:"ا", formes:["أَ","اِ","اُ"],    mot:"أَسَد",    img:"images/lion.jpg",    son:"sons/alif.mp3"  },
    { l:"ب", formes:["بَـ","ـبَـ","ـبَ"], mot:"بَطَّة",  img:"images/duck.png",    son:"sons/ba.mp3"    },
    { l:"ت", formes:["تَـ","ـتَـ","ـتَ"], mot:"تُفَّاحَة",img:"images/appel.png",  son:"sons/ta.mp3"    },
    { l:"ث", formes:["ثَـ","ـثَـ","ـثَ"], mot:"ثَعْلَب", img:"images/renard.jpg",  son:"sons/tha.mp3"   },
    { l:"ج", formes:["جَـ","ـجَـ","ـجَ"], mot:"جَمَل",   img:"images/jamal.png",   son:"sons/jim.mp3"   },
    { l:"ح", formes:["حَـ","ـحَـ","ـحَ"], mot:"حِصَان",  img:"images/hissan.png",  son:"sons/ha.mp3"    },
    { l:"خ", formes:["خَـ","ـخَـ","ـخَ"], mot:"خَرُوف",  img:"images/kharouf.png", son:"sons/kha.mp3"   },
    { l:"د", formes:["دَ","ـدَ"],          mot:"دُبّ",    img:"images/Dob.png",     son:"sons/dal.mp3"   },
    { l:"ذ", formes:["ذَ","ـذَ"],          mot:"ذِئْب",   img:"images/dhib.png",    son:"sons/dhal.mp3"  },
    { l:"ر", formes:["رَ","ـرَ"],          mot:"رُمَّان",  img:"images/roman.png",   son:"sons/ra.mp3"    },
    { l:"ز", formes:["زَ","ـزَ"],          mot:"زَرَافَة", img:"images/zarafa.png",  son:"sons/za.mp3"    },
    { l:"س", formes:["سَـ","ـسَـ","ـسَ"], mot:"سَمَكَة",  img:"images/samaka.png",  son:"sons/sin.mp3"   },
    { l:"ش", formes:["شَـ","ـشَـ","ـشَ"], mot:"شَمْس",   img:"images/shams.png",   son:"sons/shin.mp3"  },
    { l:"ص", formes:["صَـ","ـصَـ","ـصَ"], mot:"صَقْر",   img:"images/saqr.png",    son:"sons/sad.mp3"   },
    { l:"ض", formes:["ضَـ","ـضَـ","ـضَ"], mot:"ضِفْدَع", img:"images/dofda3.png",  son:"sons/dad.mp3"   },
    { l:"ط", formes:["طَـ","ـطَـ","ـطَ"], mot:"طَائِرَة", img:"images/ta2ira.png",  son:"sons/ta2.mp3"   },
    { l:"ظ", formes:["ظَـ","ـظَـ","ـظَ"], mot:"ظَرْف",   img:"images/zarf.png",    son:"sons/za2.mp3"   },
    { l:"ع", formes:["عَـ","ـعَـ","ـعَ"], mot:"عِنَب",   img:"images/ainab.png",   son:"sons/ain.mp3"   },
    { l:"غ", formes:["غَـ","ـغَـ","ـغَ"], mot:"غَزَال",  img:"images/ghazal.png",  son:"sons/ghain.mp3" },
    { l:"ف", formes:["فَـ","ـفَـ","ـفَ"], mot:"فِيل",    img:"images/feel.png",    son:"sons/fa.mp3"    },
    { l:"ق", formes:["قَـ","ـقَـ","ـقَ"], mot:"قَلَم",   img:"images/qalam.png",   son:"sons/qaf.mp3"   },
    { l:"ك", formes:["كَـ","ـكَـ","ـكَ"], mot:"كِتَاب",  img:"images/kitab.png",   son:"sons/kaf.mp3"   },
    { l:"ل", formes:["لَـ","ـلَـ","ـلَ"], mot:"لَيْمُون", img:"images/laymoun.png", son:"sons/lam.mp3"   },
    { l:"م", formes:["مَـ","ـمَـ","ـمَ"], mot:"مَوْز",   img:"images/mouz.png",    son:"sons/mim.mp3"   },
    { l:"ن", formes:["نَـ","ـنَـ","ـنَ"], mot:"نَمِر",   img:"images/namir.png",   son:"sons/noun.mp3"  },
    { l:"هـ",formes:["هَـ","ـهَـ","ـهَ"], mot:"هُدْهُد",  img:"images/hodhod.png",  son:"sons/ha2.mp3"   },
    { l:"و", formes:["وَ","ـوَ"],          mot:"وَرْدَة",  img:"images/warda.png",   son:"sons/waw.mp3"   },
    { l:"ي", formes:["يَـ","ـيَـ","ـيَ"], mot:"يَد",     img:"images/yad.png",     son:"sons/ya.mp3"    }
];


// ====== HELPER: Extract student name from ID ======
function extractStudentName(studentId, schoolId, classId) {
    if (!studentId) return "?";
    // Format: schoolId_classId_Firstname Lastname
    const sid = schoolId || "";
    const cid = classId || "";
    if (sid && cid) {
        const prefix = sid + "_" + cid + "_";
        if (studentId.startsWith(prefix)) return studentId.slice(prefix.length);
    }
    // Try to remove school_ and class_ parts
    // ID parts: school_XXXXX_class_XXXXX_Name
    const parts = studentId.split("_");
    // Find where the name starts (after school_XXXXX_class_XXXXX)
    let nameStart = 0;
    for (let i = 0; i < parts.length; i++) {
        if (parts[i] === "school" || parts[i] === "class") {
            nameStart = i + 2; // skip "school"/"class" and their ID
        }
    }
    if (nameStart > 0 && nameStart < parts.length) {
        return parts.slice(nameStart).join(" ");
    }
    return studentId.split("_").slice(2).join(" ");
}

// STATE
let currentUser=null, currentRole=null, currentSchoolId=null, currentClassId=null, currentOrgType="school";
let selectedRole="student";
let isDemoMode=false; // Mode démo 100% local, sans écriture Firebase
let letterIndex=0, isFlipped=false;
let quizMode=null, quizQuestions=[], quizCurrent=0, quizCorrect=0, quizWrong=0;
let traceSelectedLetter=0, isDrawing=false, lastX=0, lastY=0;

// FIREBASE
const getStudentData  = async id    => { if(isDemoMode && id==="demo_student") return JSON.parse(JSON.stringify(window._demoStudent||{learned:[],quizScores:[]})); if(!id) return {learned:[],quizScores:[],lastActivity:null}; await authReady; try { const s=await getDoc(doc(db,"eleves",id)); return s.exists()?{learned:[],quizScores:[],lastActivity:null,...s.data()}:{learned:[],quizScores:[],lastActivity:null}; } catch(e) { return {learned:[],quizScores:[],lastActivity:null}; } };

// ===== PROGRESSION CORAN (utilisé par les tableaux de bord prof/directeur/super-admin) =====
function totalQuranAyahs(){ return (typeof SURAHS !== "undefined" && SURAHS.length) ? SURAHS.reduce((a,s)=>a+s.ayahs,0) : 0; }
function quranMemorizedCount(data){ const qm=data?.quranMemorized||{}; return Object.values(qm).reduce((a,arr)=>a+(arr?.length||0),0); }
function quranPct(data){ const total=totalQuranAyahs(); return total>0 ? Math.round(quranMemorizedCount(data)/total*100) : 0; }
// Le % ci-dessus est basé sur le nombre de VERSETS, pas de sourates : un élève qui grappille
// quelques versets dans 10 sourates différentes peut afficher un % proche de celui d'un élève
// ayant terminé 3 sourates courtes en entier, sans qu'on distingue les deux. Ce compteur comble
// ce manque en indiquant combien de sourates sont réellement achevées à 100%.
function quranSourahsCompleted(data){
    if (typeof SURAHS === "undefined" || !SURAHS.length) return 0;
    const qm = data?.quranMemorized || {};
    return SURAHS.filter(s => (qm[s.id]?.length || 0) >= s.ayahs).length;
}
const saveStudentData = async (id,d)=> {
    if (id === currentUser && window._game) d.game = window._game; // l'état du jeu n'est jamais écrasé par une ancienne copie
    if (id === currentUser && d.niveau === undefined && typeof _studentLevel !== "undefined" && _studentLevel === 2) d.niveau = 2; // le niveau donné par le prof n'est jamais effacé
    if (isDemoMode && id === "demo_student") { window._demoStudent = JSON.parse(JSON.stringify(d)); return; }
    await authReady; return setDoc(doc(db,"eleves",id),d);
};
const delStudent      = async id    => { await authReady; return deleteDoc(doc(db,"eleves",id)); };
const getSchools      = async ()    => { await authReady; const s=await getDocs(collection(db,"ecoles")); const r={}; s.forEach(d=>r[d.id]=d.data()); return r; };
const getTeachers     = async ()    => { await authReady; const s=await getDocs(collection(db,"profs")); const r={}; s.forEach(d=>r[d.id]=d.data()); return r; };
const getAllStudents   = async ()    => { const s=await getDocs(collection(db,"eleves")); const r={}; s.forEach(d=>r[d.id]=d.data()); return r; };

// SCREENS
window.showScreen = id => {
    document.querySelectorAll(".screen").forEach(s=>{s.classList.remove("active");s.classList.add("hidden");});
    document.getElementById(id).classList.remove("hidden");
    document.getElementById(id).classList.add("active");
};

// LOGIN
window.selectRole = (role,btn) => {
    selectedRole=role;
    document.querySelectorAll(".role-card").forEach(b=>b.classList.remove("active")); btn.classList.add("active");
    const formRole = role === "parent" ? "student" : role; // le parent réutilise le même formulaire que l'élève
    ["student","teacher","schooladmin","superadmin"].forEach(r=>document.getElementById("form-"+r).classList.toggle("hidden",r!==formRole));
    const loginBtn = document.getElementById("student-login-btn");
    const pinInput = document.getElementById("student-pin");
    if (loginBtn && formRole === "student") {
        if (role === "parent") {
            loginBtn.textContent = "👁️ عرض متابعة ابني / Voir le suivi";
            loginBtn.setAttribute("onclick", "loginParent()");
            if (pinInput) pinInput.placeholder = "🔐 رمز ولي الأمر (Code parent)";
        } else {
            loginBtn.textContent = "ابدأ التعلم ✨";
            loginBtn.setAttribute("onclick", "loginStudent()");
            if (pinInput) pinInput.placeholder = "🔐 رمز التلميذ (Code élève)";
        }
    }
};

window.loadClasses = async () => {
    const sid=document.getElementById("student-school").value;
    const sel=document.getElementById("student-class");
    sel.innerHTML='<option value="">-- اختر القسم --</option>';
    if(!sid) return;
    const school=(await getDoc(doc(db,"ecoles",sid))).data();
    if(school?.classes) Object.entries(school.classes).forEach(([id,cl])=>sel.innerHTML+=`<option value="${id}">${cl.name}</option>`);
};

// ===== TRADUCTION DES NOMS DE FONCTIONNALITÉS (fixée par école à la création) =====
// Affiche : emoji + arabe + " / " + langue choisie (élève), ou emoji + langue choisie (prof/directeur, base FR)
const FEATURE_I18N = {
    // Écran d'accueil (avant toute connexion)
    "login-sub":       { emoji:"", ar:"تعلّم الأبجدية العربية بطريقة ممتعة", fr:"Apprends l'alphabet arabe de façon amusante", nl:"Leer het Arabische alfabet op een leuke manier", en:"Learn the Arabic alphabet in a fun way", es:"Aprende el alfabeto árabe de forma divertida" },
    "role-label-text": { emoji:"", ar:"من أنت؟", fr:"Qui es-tu ?", nl:"Wie ben je?", en:"Who are you?", es:"¿Quién eres?" },
    // Onglets élève (arabe toujours affiché + langue secondaire)
    "tab-btn-learn":      { emoji:"📖", ar:"تعلّم",  fr:"Apprendre",        nl:"Leren",            en:"Learn",       es:"Aprender" },
    "tab-btn-harakat":    { emoji:"🔤", ar:"الحركات", fr:"Voyelles",         nl:"Klinkertekens",    en:"Vowel marks", es:"Vocales" },
    "tab-btn-games":      { emoji:"🎮", ar:"ألعاب", fr:"Jeux", nl:"Spelletjes", en:"Games", es:"Juegos" },
    "tab-btn-quiz":       { emoji:"🎯", ar:"اختبار", fr:"Quiz",             nl:"Quiz",             en:"Quiz",        es:"Cuestionario" },
    "tab-btn-trace":      { emoji:"✏️", ar:"أتتبع",  fr:"Tracé",            nl:"Natrekken",        en:"Tracing",     es:"Trazado" },
    "tab-btn-exercises":  { emoji:"📋", ar:"تمارين", fr:"Exercices",        nl:"Oefeningen",       en:"Exercises",   es:"Ejercicios" },
    "tab-btn-words":      { emoji:"🧩", ar:"اقرأ الكلمات", fr:"Lire des mots", nl:"Woorden lezen", en:"Reading words", es:"Leer palabras" },
    "btn-board":          { emoji:"🖥️", ar:"السبّورة", fr:"Tableau", nl:"Digibord", en:"Board", es:"Pizarra" },
    "tab-btn-themes":     { emoji:"🎨", ar:"مفردات حسب المواضيع", fr:"Vocabulaire par thèmes", nl:"Woordenschat per thema", en:"Vocabulary by theme", es:"Vocabulario por temas" },
    "tab-btn-write":      { emoji:"✍️", ar:"أكتب", fr:"Écrire", nl:"Schrijven", en:"Writing", es:"Escribir" },
    "tab-btn-sentences":  { emoji:"💬", ar:"جمل قصيرة", fr:"Petites phrases", nl:"Korte zinnen", en:"Short sentences", es:"Frases cortas" },
    "tab-btn-rules":      { emoji:"☀️", ar:"قواعد القراءة", fr:"Règles de lecture", nl:"Leesregels", en:"Reading rules", es:"Reglas de lectura" },
    "tab-btn-vocab":      { emoji:"🗂️", ar:"مفردات", fr:"Vocabulaire",      nl:"Woordenschat",     en:"Vocabulary",  es:"Vocabulario" },
    "tab-btn-quran":      { emoji:"🕌", ar:"القرآن", fr:"Coran",            nl:"Koran",            en:"Quran",       es:"Corán" },
    // Onglets professeur (arabe + langue choisie, base FR si aucune langue)
    "t-tab-btn-students":    { emoji:"👥", ar:"الطلاب",     fr:"Élèves",           nl:"Leerlingen",       en:"Students",    es:"Alumnos" },
    "t-tab-btn-classlist":   { emoji:"📋", ar:"قائمة الفصل", fr:"Liste de classe",  nl:"Klaslijst",        en:"Class list",  es:"Lista de clase" },
    "t-tab-btn-attendance":  { emoji:"📅", ar:"الحضور",     fr:"Appel",            nl:"Aanwezigheid",     en:"Attendance",  es:"Asistencia" },
    "t-tab-btn-exercises":   { emoji:"✏️", ar:"تمارين",     fr:"Exercices",        nl:"Oefeningen",       en:"Exercises",   es:"Ejercicios" },
    "t-tab-btn-submissions": { emoji:"📬", ar:"الأعمال المُسلَّمة", fr:"Travaux rendus",   nl:"Ingeleverd werk",  en:"Submissions", es:"Trabajos entregados" },
    "t-tab-btn-recordings":  { emoji:"🎙️", ar:"التسجيلات الصوتية", fr:"Enregistrements",  nl:"Opnames",          en:"Recordings",  es:"Grabaciones" },
    // Onglets directeur (arabe + langue choisie, base FR si aucune langue)
    "sa-tab-btn-classes":  { emoji:"📚", ar:"الفصول",     fr:"Classes",       nl:"Klassen",       en:"Classes",      es:"Clases" },
    "sa-tab-btn-teachers": { emoji:"👩‍🏫", ar:"المعلمون",   fr:"Professeurs",   nl:"Leerkrachten",  en:"Teachers",     es:"Profesores" },
    "sa-tab-btn-absences": { emoji:"📅", ar:"الغيابات",   fr:"Absences",      nl:"Afwezigheden",  en:"Absences",     es:"Ausencias" },
    "sa-tab-btn-stats":    { emoji:"📊", ar:"الإحصائيات", fr:"Statistiques",  nl:"Statistieken",  en:"Statistics",   es:"Estadísticas" },
    "sa-tab-btn-settings": { emoji:"⚙️", ar:"الإعدادات",  fr:"Paramètres",    nl:"Instellingen",  en:"Settings",     es:"Configuración" },
    // Écran lettre (carte, navigation, actions)
    "btn-back-menu":    { emoji:"", ar:"← رجوع",   fr:"← Menu",    nl:"← Menu",     en:"← Menu",    es:"← Menú" },
    "btn-flip-card":    { emoji:"🔄", ar:"اقلب",     fr:"Retourner", nl:"Omdraaien",  en:"Flip",      es:"Voltear" },
    "btn-play-sound":   { emoji:"🔊", ar:"استمع",    fr:"Écouter",   nl:"Luisteren",  en:"Listen",    es:"Escuchar" },
    "btn-mark-learned": { emoji:"✅", ar:"فهمت!",    fr:"Compris !", nl:"Begrepen!",  en:"Got it!",   es:"¡Entendido!" },
    // Écran Quiz
    "quiz-title":       { emoji:"", ar:"وقت الاختبار!", fr:"C'est l'heure du quiz !", nl:"Tijd voor de quiz!", en:"Quiz time!", es:"¡Hora del cuestionario!" },
    "quiz-subtitle":    { emoji:"", ar:"هل أنت مستعد؟", fr:"Es-tu prêt ?", nl:"Ben je klaar?", en:"Are you ready?", es:"¿Estás listo?" },
    "quiz-mode-image":  { emoji:"", ar:"ما هذه الصورة؟", fr:"Quelle est cette image ?", nl:"Wat is deze afbeelding?", en:"What is this picture?", es:"¿Qué es esta imagen?" },
    "quiz-mode-letter": { emoji:"", ar:"ما هذا الحرف؟", fr:"Quelle est cette lettre ?", nl:"Welke letter is dit?", en:"What is this letter?", es:"¿Qué letra es esta?" },
    "quiz-mode-harakat":{ emoji:"", ar:"ما هذا المقطع؟", fr:"Quelle syllabe entends-tu ?", nl:"Welke lettergreep hoor je?", en:"Which syllable do you hear?", es:"¿Qué sílaba oyes?" },
    "quiz-mode-word":   { emoji:"", ar:"ما هذه الكلمة؟", fr:"Quel est ce mot ?", nl:"Wat is dit woord?", en:"What is this word?", es:"¿Qué palabra es esta?" },
    "btn-quiz-reset":      { emoji:"🔄", ar:"إعادة", fr:"Recommencer", nl:"Opnieuw", en:"Retry", es:"Reintentar" },
    "btn-quiz-gotolearn":  { emoji:"📖", ar:"تعلّم", fr:"Apprendre", nl:"Leren", en:"Learn", es:"Aprender" },
    // Écran Vocabulaire (filtres)
    "vocab-filter-all":     { emoji:"🌟", ar:"الكل",     fr:"Tout",    nl:"Alles",   en:"All",    es:"Todo" },
    "vocab-filter-letters": { emoji:"🔤", ar:"الحروف",   fr:"Lettres", nl:"Letters", en:"Letters",es:"Letras" },
    "vocab-filter-family":  { emoji:"👨‍👩‍👧", ar:"العائلة", fr:"Famille", nl:"Familie", en:"Family", es:"Familia" },
    "vocab-filter-colors":  { emoji:"🎨", ar:"الألوان",  fr:"Couleurs",nl:"Kleuren", en:"Colors", es:"Colores" },
    "vocab-filter-body":    { emoji:"🧍", ar:"الجسم",    fr:"Corps",   nl:"Lichaam", en:"Body",   es:"Cuerpo" },
    "vocab-filter-house":   { emoji:"🏠", ar:"المنزل",   fr:"Maison",  nl:"Huis",    en:"House",  es:"Casa" },
    // Écran Coran
    "quran-back-btn":  { emoji:"", ar:"← رجوع", fr:"← Retour", nl:"← Terug", en:"← Back", es:"← Volver" },
    "qmode-listen":    { emoji:"🎧", ar:"استمع", fr:"Écouter",   nl:"Luisteren", en:"Listen",   es:"Escuchar" },
    "qmode-read":      { emoji:"📖", ar:"اقرأ",  fr:"Lire",      nl:"Lezen",     en:"Read",     es:"Leer" },
    "qmode-memorize":  { emoji:"🧠", ar:"احفظ",  fr:"Mémoriser", nl:"Onthouden", en:"Memorize", es:"Memorizar" },
    "qmode-quiz":      { emoji:"✅", ar:"اختبر", fr:"Tester",    nl:"Testen",    en:"Test",     es:"Probar" },
    // Écran Tracé
    "trace-title":       { emoji:"✏️", ar:"تتبّع الحرف", fr:"Tracer la lettre", nl:"Letter natrekken", en:"Trace the letter", es:"Trazar la letra" },
    "autowrite-title":   { emoji:"🖊️", ar:"الكتابة التلقائية للحرف", fr:"Écriture automatique de la lettre", nl:"Automatisch schrijven van de letter", en:"Automatic letter writing", es:"Escritura automática de la letra" },
    "trace-color-label": { emoji:"🎨", ar:"اللون", fr:"Couleur",  nl:"Kleur",  en:"Color",  es:"Color" },
    "trace-size-label":  { emoji:"✏️", ar:"الحجم", fr:"Taille",   nl:"Grootte",en:"Size",   es:"Tamaño" },
    "eraser-btn":        { emoji:"🗑️", ar:"ممحاة", fr:"Gomme",    nl:"Gum",    en:"Eraser", es:"Borrador" },
    "btn-clear-all":     { emoji:"🗑️", ar:"كل شيء", fr:"Tout effacer", nl:"Alles wissen", en:"Clear all", es:"Borrar todo" },
    "btn-save-trace":    { emoji:"💾", ar:"احفظ",  fr:"Enregistrer", nl:"Opslaan", en:"Save", es:"Guardar" },
    // Tableau de bord professeur
    "t-chart-title-progress":    { emoji:"📊", ar:"التقدّم",           fr:"Progression",        nl:"Voortgang",        en:"Progress",        es:"Progreso" },
    "t-chart-title-donut":       { emoji:"🍩", ar:"حالة الفصل",        fr:"État de la classe",  nl:"Status van de klas",en:"Class status",    es:"Estado de la clase" },
    "t-chart-title-hardletters": { emoji:"🔥", ar:"الحروف الصعبة",     fr:"Lettres difficiles", nl:"Moeilijke letters", en:"Difficult letters", es:"Letras difíciles" },
    "th-t-eleve":       { emoji:"👤", ar:"التلميذ",  fr:"Élève",      nl:"Leerling",  en:"Student",  es:"Alumno" },
    "th-t-progression": { emoji:"📊", ar:"التقدّم",  fr:"Progression",nl:"Voortgang", en:"Progress", es:"Progreso" },
    "th-t-quiz":        { emoji:"🏆", ar:"اختبار",  fr:"Quiz",       nl:"Quiz",      en:"Quiz",     es:"Cuestionario" },
    "th-t-harakat":     { emoji:"🔤", ar:"الحركات", fr:"Harakat", nl:"Harakat", en:"Harakat", es:"Harakat" },
    "th-t-quran":       { emoji:"📖", ar:"القرآن", fr:"Coran", nl:"Koran", en:"Quran", es:"Corán" },
    "th-t-activite":    { emoji:"📅", ar:"النشاط",  fr:"Activité",   nl:"Activiteit",en:"Activity", es:"Actividad" },
    "t-attendance-title": { emoji:"📅", ar:"تسجيل الحضور", fr:"Faire l'appel", nl:"Aanwezigheid noteren", en:"Take attendance", es:"Pasar lista" },
    "btn-load-attendance":{ emoji:"📋", ar:"تحميل", fr:"Charger", nl:"Laden", en:"Load", es:"Cargar" },
    "classlist-title":   { emoji:"📋", ar:"قائمة تلاميذ فصلي", fr:"Liste des élèves de ma classe", nl:"Leerlingenlijst van mijn klas", en:"My class student list", es:"Lista de alumnos de mi clase" },
    "btn-print-classlist":{ emoji:"🖨️", ar:"طباعة", fr:"Imprimer", nl:"Afdrukken", en:"Print", es:"Imprimir" },
    "t-createex-title":  { emoji:"➕", ar:"إنشاء تمرين", fr:"Créer un exercice", nl:"Oefening maken", en:"Create an exercise", es:"Crear un ejercicio" },
    "ex-type-letter":    { emoji:"🔤", ar:"حرف", fr:"Lettre", nl:"Letter", en:"Letter", es:"Letra" },
    "ex-type-word":      { emoji:"📝", ar:"كلمة", fr:"Mot",  nl:"Woord",  en:"Word",   es:"Palabra" },
    "ex-type-forme":     { emoji:"🔀", ar:"أشكال", fr:"Formes", nl:"Vormen", en:"Shapes", es:"Formas" },
    "ex-type-free":      { emoji:"✏️", ar:"حر",   fr:"Libre",  nl:"Vrij",   en:"Free",   es:"Libre" },
    "btn-publish-exercise": { emoji:"📋", ar:"نشر التمرين", fr:"Publier l'exercice", nl:"Oefening publiceren", en:"Publish the exercise", es:"Publicar el ejercicio" },
    // Tableau de bord directeur
    "sa-addclass-title":   { emoji:"➕", ar:"إضافة فصل", fr:"Ajouter une classe", nl:"Klas toevoegen", en:"Add a class", es:"Añadir una clase" },
    "btn-add-class":       { emoji:"", ar:"إضافة 📚", fr:"Ajouter 📚", nl:"Toevoegen 📚", en:"Add 📚", es:"Añadir 📚" },
    "sa-students-title":   { emoji:"👥", ar:"قائمة التلاميذ", fr:"Liste des élèves", nl:"Leerlingenlijst", en:"Student list", es:"Lista de alumnos" },
    "btn-close-stupanel":  { emoji:"✕", ar:"إغلاق", fr:"Fermer", nl:"Sluiten", en:"Close", es:"Cerrar" },
    "btn-add-student":     { emoji:"➕", ar:"إضافة", fr:"Ajouter", nl:"Toevoegen", en:"Add", es:"Añadir" },
    "sa-import-excel-title": { emoji:"📊", ar:"استيراد من Excel", fr:"Importer depuis Excel", nl:"Importeren vanuit Excel", en:"Import from Excel", es:"Importar desde Excel" },
    "btn-export-teacher":  { emoji:"📥", ar:"تصدير", fr:"Export", nl:"Exporteren", en:"Export", es:"Exportar" },
    "btn-export-school":   { emoji:"📥", ar:"تصدير", fr:"Export", nl:"Exporteren", en:"Export", es:"Exportar" },
    "btn-registre-school": { emoji:"📋", ar:"السجلّ", fr:"Registre", nl:"Register", en:"Register", es:"Registro" },
    "btn-pick-excel":      { emoji:"📂", ar:"اختيار ملف", fr:"Choisir un fichier", nl:"Bestand kiezen", en:"Choose a file", es:"Elegir un archivo" },
    "btn-import-excel":    { emoji:"📥", ar:"استيراد", fr:"Importer", nl:"Importeren", en:"Import", es:"Importar" },
    "sa-addteacher-title": { emoji:"➕", ar:"إضافة معلم", fr:"Ajouter un professeur", nl:"Leerkracht toevoegen", en:"Add a teacher", es:"Añadir un profesor" },
    "btn-add-teacher":     { emoji:"", ar:"إضافة 👩‍🏫", fr:"Ajouter 👩‍🏫", nl:"Toevoegen 👩‍🏫", en:"Add 👩‍🏫", es:"Añadir 👩‍🏫" },
    "sa-absences-title":   { emoji:"📅", ar:"متابعة الغيابات", fr:"Suivi des absences", nl:"Opvolging afwezigheden", en:"Absence tracking", es:"Seguimiento de ausencias" },
    "btn-export-absences": { emoji:"📥", ar:"تصدير Excel", fr:"Export Excel", nl:"Exporteren naar Excel", en:"Export to Excel", es:"Exportar a Excel" },
    "sa-chart-title-classes": { emoji:"📊", ar:"التقدّم حسب الفصل", fr:"Progression par classe", nl:"Voortgang per klas", en:"Progress by class", es:"Progreso por clase" },
    "sa-chart-title-donut":   { emoji:"🍩", ar:"نظرة عامة على المدرسة", fr:"Vue globale école", nl:"Algemeen schooloverzicht", en:"School overview", es:"Vista general de la escuela" },
    "sa-chart-title-hard":    { emoji:"🔥", ar:"أصعب الحروف", fr:"Lettres les plus difficiles", nl:"Moeilijkste letters", en:"Most difficult letters", es:"Letras más difíciles" },
    "sa-chart-title-quran":   { emoji:"📖", ar:"تقدّم القرآن حسب الفصل", fr:"Progression Coran par classe", nl:"Koran-voortgang per klas", en:"Quran progress by class", es:"Progreso del Corán por clase" },
    "sa-th-eleve":       { emoji:"👤", ar:"التلميذ", fr:"Élève",   nl:"Leerling",  en:"Student",  es:"Alumno" },
    "sa-th-classe":      { emoji:"📚", ar:"الفصل",   fr:"Classe",  nl:"Klas",      en:"Class",    es:"Clase" },
    "sa-th-progression": { emoji:"📊", ar:"التقدّم", fr:"Progression", nl:"Voortgang", en:"Progress", es:"Progreso" },
    "sa-th-quiz":        { emoji:"🏆", ar:"اختبار", fr:"Quiz",    nl:"Quiz",      en:"Quiz",     es:"Cuestionario" },
    "sa-th-activite":    { emoji:"📅", ar:"النشاط", fr:"Activité",nl:"Activiteit",en:"Activity", es:"Actividad" },
    "sa-th-harakat":     { emoji:"🔤", ar:"الحركات", fr:"Harakat", nl:"Harakat", en:"Harakat", es:"Harakat" },
    "sa-th-coran":       { emoji:"📖", ar:"القرآن", fr:"Coran",   nl:"Koran",     en:"Quran",    es:"Corán" },
    "sa-logo-note": { emoji:"", ar:"أضيفوا شعار مدرستكم: سيظهر في التطبيق لتلاميذكم ومعلّميكم ولكم", fr:"Ajoutez le logo de votre école : il apparaîtra dans l'application pour vos élèves, vos professeurs et vous-même.", nl:"Voeg het logo van uw school toe: het verschijnt in de app voor uw leerlingen, uw leerkrachten en uzelf.", en:"Add your school's logo: it will appear in the app for your pupils, your teachers and yourself.", es:"Añada el logo de su escuela: aparecerá en la aplicación para sus alumnos, sus profesores y usted." },
    "sa-code-note": { emoji:"", ar:"أعطوا هذا الرمز لتلاميذكم: يكتبونه عند الدخول للالتحاق بمدرستكم، دون أن يروا قائمة المدارس الأخرى", fr:"Communiquez ce code à vos élèves : ils le saisiront à la connexion pour rejoindre votre école, sans jamais voir la liste des autres écoles inscrites sur la plateforme.", nl:"Geef deze code aan uw leerlingen: ze voeren hem in bij het aanmelden om bij uw school te komen, zonder ooit de lijst van andere scholen te zien.", en:"Give this code to your pupils: they enter it when logging in to join your school, without ever seeing the list of other schools.", es:"Comunique este código a sus alumnos: lo introducirán al conectarse para unirse a su escuela, sin ver nunca la lista de las demás escuelas." },
    "btn-family-teach":  { emoji:"✏️", ar:"تمارين ومتابعة", fr:"Exercices et suivi", nl:"Oefeningen en opvolging", en:"Exercises and follow-up", es:"Ejercicios y seguimiento" },
    "btn-back-family":   { emoji:"↩️", ar:"رجوع", fr:"Retour", nl:"Terug", en:"Back", es:"Volver" },
    "sa-qr-text": { emoji:"📱", ar:"امسحوه بكاميرا الهاتف: يُفتح التطبيق ورمز المدرسة مكتوب", fr:"Scannez avec l'appareil photo du téléphone : l'appli s'ouvre avec le code déjà rempli.", nl:"Scan met de camera van de telefoon: de app opent met de code al ingevuld.", en:"Scan with the phone camera: the app opens with the code already filled in.", es:"Escanee con la cámara del teléfono: la app se abre con el código ya puesto." },
    "btn-choose-logo": { emoji:"📁", ar:"اختيار صورة من جهازي", fr:"Choisir une image sur mon appareil", nl:"Een afbeelding op mijn toestel kiezen", en:"Choose a picture on my device", es:"Elegir una imagen de mi dispositivo" },
    "sa-logo-url-toggle": { emoji:"🔗", ar:"لديّ رابط صورة على الإنترنت", fr:"J'ai déjà un lien d'image en ligne", nl:"Ik heb al een link naar een afbeelding", en:"I already have an online image link", es:"Ya tengo un enlace de imagen en línea" },
    "btn-save-logo": { emoji:"💾", ar:"حفظ هذا الرابط", fr:"Enregistrer ce lien", nl:"Deze link opslaan", en:"Save this link", es:"Guardar este enlace" },
    "sa-sound-title": { emoji:"🔔", ar:"صوت ظهور الشعار", fr:"Son à l'apparition du logo", nl:"Geluid bij het verschijnen van het logo", en:"Sound when the logo appears", es:"Sonido al aparecer el logo" },
    "sa-sound-note":  { emoji:"", ar:"يُسمع عندما يُدخل التلميذ رمز المدرسة ويظهر الشعار. اضغط ▶ للاستماع، ثمّ اختر", fr:"Il retentit quand l'élève entre le code de l'école et que le logo apparaît. Touchez ▶ pour écouter, puis choisissez.", nl:"Het klinkt wanneer de leerling de schoolcode invoert en het logo verschijnt. Tik op ▶ om te luisteren en kies dan.", en:"It plays when the pupil enters the school code and the logo appears. Tap ▶ to listen, then choose.", es:"Suena cuando el alumno introduce el código de la escuela y aparece el logo. Toque ▶ para escuchar y luego elija." },
    "sa-settings-logo-title": { emoji:"🎨", ar:"تخصيص المدرسة", fr:"Personnalisation de l'école", nl:"Personalisatie van de school", en:"School customization", es:"Personalización de la escuela" },
    "btn-save-logo":     { emoji:"💾", ar:"حفظ الشعار", fr:"Enregistrer le logo", nl:"Logo opslaan", en:"Save the logo", es:"Guardar el logo" },
    "sa-settings-code-title": { emoji:"🔑", ar:"رمز مدرستك", fr:"Code de votre école", nl:"Code van uw school", en:"Your school code", es:"Código de su escuela" },
    "sa-import-excel-note":   { emoji:"", ar:"الملف يجب أن يحتوي على عمودين: الاسم الأول واسم العائلة", fr:"Le fichier doit avoir 2 colonnes : Prénom et Nom", nl:"Het bestand moet 2 kolommen hebben: Voornaam en Achternaam", en:"The file must have 2 columns: First name and Last name", es:"El archivo debe tener 2 columnas: Nombre y Apellido" },
    "sa-logo-help":           { emoji:"", ar:"الصقوا رابط صورة (PNG/JPG). يمكنكم استضافة الشعار مجانًا عبر خدمة مثل imgur.com إذا لم يكن لديكم رابط بعد", fr:"Collez le lien d'une image (PNG/JPG). Vous pouvez héberger votre logo gratuitement sur imgur.com si vous n'avez pas encore de lien.", nl:"Plak de link van een afbeelding (PNG/JPG). U kunt uw logo gratis hosten via imgur.com als u nog geen link hebt.", en:"Paste the link of an image (PNG/JPG). You can host your logo for free on imgur.com if you don't have a link yet.", es:"Pegue el enlace de una imagen (PNG/JPG). Puede alojar su logo gratis en imgur.com si aún no tiene un enlace." },
    "msg-modal-note":         { emoji:"", ar:"هذه الرسالة ستكون مرئية لولي الأمر في مساحة المتابعة الخاصة به", fr:"Ce message sera visible par le parent dans son espace de suivi.", nl:"Dit bericht zal zichtbaar zijn voor de ouder in zijn opvolgingsruimte.", en:"This message will be visible to the parent in their tracking space.", es:"Este mensaje será visible para el padre en su espacio de seguimiento." },
    "msg-cancel-btn":         { emoji:"", ar:"إلغاء", fr:"Annuler", nl:"Annuleren", en:"Cancel", es:"Cancelar" },
    // Fenêtre d'enregistrement vocal
    "rec-modal-title":  { emoji:"🎙️", ar:"سجّل صوتك", fr:"Enregistre ta voix", nl:"Neem je stem op", en:"Record your voice", es:"Graba tu voz" },
    "rec-start-btn":    { emoji:"🔴", ar:"ابدأ التسجيل", fr:"Démarrer", nl:"Starten", en:"Start", es:"Empezar" },
    "rec-stop-btn":     { emoji:"⏹️", ar:"إيقاف", fr:"Arrêter", nl:"Stoppen", en:"Stop", es:"Detener" },
    "rec-close-btn":    { emoji:"", ar:"إغلاق", fr:"Fermer", nl:"Sluiten", en:"Close", es:"Cerrar" },
    "quran-header-sub": { emoji:"", ar:"تعلّم القرآن الكريم", fr:"Apprendre le Coran", nl:"De Koran leren", en:"Learning the Quran", es:"Aprender el Corán" },
    "rec-send-btn":     { emoji:"📤", ar:"إرسال إلى والديّ", fr:"Envoyer à mes parents", nl:"Naar mijn ouders sturen", en:"Send to my parents", es:"Enviar a mis padres" },
    "btn-autowrite-play": { emoji:"▶️", ar:"عرض الكتابة", fr:"Voir l'écriture", nl:"Schrijven tonen", en:"Show writing", es:"Ver la escritura" },
    "autowrite-help":     { emoji:"", ar:"اختر حرفًا وشكلاً، ثم اضغط \"عرض الكتابة\" لمشاهدة الحرف يُكتب تلقائيًا", fr:"Choisis une lettre et une forme, puis appuie sur \"Voir l'écriture\" pour regarder la lettre s'écrire automatiquement", nl:"Kies een letter en een vorm, druk dan op \"Schrijven tonen\" om de letter automatisch te zien schrijven", en:"Choose a letter and a shape, then press \"Show writing\" to watch the letter write itself", es:"Elige una letra y una forma, luego pulsa \"Ver la escritura\" para ver cómo se escribe la letra automáticamente" },
    // Onglet Communication (directeur)
    "sa-tab-btn-comms":       { emoji:"📢", ar:"التواصل", fr:"Communication", nl:"Communicatie", en:"Communication", es:"Comunicación" },
    "sa-comms-ann-title":     { emoji:"📢", ar:"إعلان عام", fr:"Annonce diffusée", nl:"Algemene mededeling", en:"Broadcast announcement", es:"Anuncio general" },
    "sa-comms-ann-sub":       { emoji:"", ar:"مرئي لجميع المستلمين المختارين، دون إمكانية الرد", fr:"Visible par tous les destinataires choisis, sans réponse possible.", nl:"Zichtbaar voor alle gekozen ontvangers, geen antwoord mogelijk.", en:"Visible to all chosen recipients, no reply possible.", es:"Visible para todos los destinatarios elegidos, sin respuesta posible." },
    "sa-comms-ann-send-teachers": { emoji:"👩‍🏫", ar:"إرسال إلى المعلمين", fr:"Envoyer aux professeurs", nl:"Verzenden naar leerkrachten", en:"Send to teachers", es:"Enviar a los profesores" },
    "sa-comms-ann-send-parents":  { emoji:"👪", ar:"إرسال إلى أولياء الأمور", fr:"Envoyer aux parents", nl:"Verzenden naar ouders", en:"Send to parents", es:"Enviar a los padres" },
    "sa-comms-teacher-title": { emoji:"👩‍🏫", ar:"رسالة مباشرة إلى معلم", fr:"Message direct à un professeur", nl:"Direct bericht aan een leerkracht", en:"Direct message to a teacher", es:"Mensaje directo a un profesor" },
    "sa-comms-parent-title":  { emoji:"👪", ar:"رسالة مباشرة إلى ولي أمر", fr:"Message direct à un parent", nl:"Direct bericht aan een ouder", en:"Direct message to a parent", es:"Mensaje directo a un padre" },
    // Onglet Communication (professeur)
    "t-tab-btn-comms":     { emoji:"📢", ar:"التواصل", fr:"Communication", nl:"Communicatie", en:"Communication", es:"Comunicación" },
    "t-comms-ann-title":   { emoji:"📢", ar:"إعلانات الإدارة", fr:"Annonces de la direction", nl:"Mededelingen van de directie", en:"Announcements from the principal", es:"Anuncios de la dirección" },
    "t-comms-thread-title":{ emoji:"💬", ar:"محادثة مع الإدارة", fr:"Discussion avec la direction", nl:"Gesprek met de directie", en:"Discussion with the principal", es:"Conversación con la dirección" },
};

// Langue secondaire actuellement active (mémorisée pour être réutilisée par d'autres fonctions,
// ex: le compteur de progression généré dynamiquement en JS).
let currentUILang = "";

// Traductions des textes générés dynamiquement en JS (pas de simple libellé de bouton statique)
const DYNAMIC_I18N = {
    lettresApprises: { fr:"lettres apprises", nl:"geleerde letters", en:"letters learned", es:"letras aprendidas" },
    noExercises:      { fr:"Aucun exercice pour l'instant", nl:"Momenteel geen oefeningen", en:"No exercises right now", es:"No hay ejercicios por ahora" },
    noExercisesSub:   { fr:"Les exercices du professeur apparaîtront ici", nl:"De oefeningen van de leerkracht verschijnen hier", en:"The teacher's exercises will appear here", es:"Los ejercicios del profesor aparecerán aquí" },
    typeLetter:       { fr:"Écris la lettre",  nl:"Schrijf de letter", en:"Write the letter", es:"Escribe la letra" },
    typeWord:         { fr:"Écris le mot",     nl:"Schrijf het woord", en:"Write the word",   es:"Escribe la palabra" },
    typeForme:        { fr:"Les formes",       nl:"Vormen",            en:"Shapes",           es:"Formas" },
    typeInstruction:  { fr:"Consigne",         nl:"Instructie",        en:"Instruction",      es:"Instrucción" },
    statusSent:       { fr:"Envoyé",           nl:"Verzonden",         en:"Sent",             es:"Enviado" },
    statusPending:    { fr:"En attente",       nl:"In afwachting",     en:"Pending",          es:"Pendiente" },
    btnStartExercise: { fr:"Commencer l'exercice", nl:"Oefening starten", en:"Start the exercise", es:"Empezar el ejercicio" },
    sentToTeacher:    { fr:"Envoyé au professeur",  nl:"Verzonden naar de leerkracht", en:"Sent to the teacher", es:"Enviado al profesor" },
    whiteBg:          { fr:"Fond blanc",       nl:"Witte achtergrond",  en:"White background", es:"Fondo blanco" },
    notebookLines:    { fr:"Lignes de cahier", nl:"Schriftlijnen",      en:"Notebook lines",   es:"Líneas de cuaderno" },
    prevAyah:         { fr:"Précédent", nl:"Vorige",   en:"Previous", es:"Anterior" },
    nextAyah:         { fr:"Suivant",   nl:"Volgende", en:"Next",     es:"Siguiente" },
    listenFullSurah:  { fr:"Écouter la sourate complète", nl:"Luister naar de volledige soera", en:"Listen to the whole surah", es:"Escuchar la sura completa" },
    readingInProgress:{ fr:"Lecture en cours...", nl:"Bezig met lezen...", en:"Reading...", es:"Leyendo..." },
    pauseReading:     { fr:"Pause",   nl:"Pauzeren", en:"Pause",  es:"Pausa" },
    resumeReading:    { fr:"Reprendre", nl:"Hervatten", en:"Resume", es:"Reanudar" },
    stopReading:      { fr:"Arrêter",  nl:"Stoppen",  en:"Stop",   es:"Detener" },
    noClasses:        { fr:"Aucune classe — ajoutez-en une", nl:"Geen klas — voeg er een toe", en:"No class — add one", es:"Ninguna clase — añada una" },
    noExercisesCreated: { fr:"Aucun exercice créé", nl:"Geen oefening aangemaakt", en:"No exercise created", es:"Ningún ejercicio creado" },
    noSubmissions:    { fr:"Aucun travail rendu", nl:"Geen ingeleverd werk", en:"No submitted work", es:"Ningún trabajo entregado" },
    noStudentsYet:    { fr:"Aucun élève — ajoutez-en ci-dessus", nl:"Geen leerling — voeg er hierboven een toe", en:"No student — add one above", es:"Ningún alumno — añada uno arriba" },
    recDone:          { fr:"Enregistré ! Réécoutez-vous puis envoyez", nl:"Opgenomen! Beluister uzelf en verstuur", en:"Recorded! Listen back then send", es:"¡Grabado! Escúchate y envía" },
    recInProgress:    { fr:"Enregistrement en cours...", nl:"Bezig met opnemen...", en:"Recording...", es:"Grabando..." },
    recMicError:      { fr:"Impossible d'accéder au microphone", nl:"Kan geen toegang krijgen tot de microfoon", en:"Cannot access the microphone", es:"No se puede acceder al micrófono" },
    recSending:       { fr:"Envoi en cours...", nl:"Bezig met verzenden...", en:"Sending...", es:"Enviando..." },
    recSent:          { fr:"Envoyé à tes parents ! Ils l'écouteront puis le transmettront au professeur.", nl:"Naar je ouders gestuurd! Zij beluisteren het en sturen het door naar de leerkracht.", en:"Sent to your parents! They will listen and pass it on to the teacher.", es:"¡Enviado a tus padres! Lo escucharán y se lo pasarán al profesor." },
    parentSpace:      { fr:"Suivi parent", nl:"Opvolging ouder", en:"Parent tracking", es:"Seguimiento de padres" },
    pLetters:         { fr:"Lettres", nl:"Letters", en:"Letters", es:"Letras" },
    pQuran:           { fr:"Coran (versets)", nl:"Koran (verzen)", en:"Quran (verses)", es:"Corán (versículos)" },
    pSourahs:         { fr:"Sourates complètes", nl:"Volledige soera's", en:"Complete surahs", es:"Suras completas" },
    pQuiz:            { fr:"Quiz", nl:"Quiz", en:"Quiz", es:"Cuestionarios" },
    pLastActivity:    { fr:"Dernière activité", nl:"Laatste activiteit", en:"Last activity", es:"Última actividad" },
    pNoActivity:      { fr:"Pas encore d'activité", nl:"Nog geen activiteit", en:"No activity yet", es:"Aún no hay actividad" },
    pNoAnn:           { fr:"Aucune annonce pour l'instant", nl:"Momenteel geen aankondigingen", en:"No announcements yet", es:"No hay anuncios por ahora" },
    pCatGeneral:      { fr:"Général", nl:"Algemeen", en:"General", es:"General" },
    pCatAbsence:      { fr:"Absence", nl:"Afwezigheid", en:"Absence", es:"Ausencia" },
    pCatConduct:      { fr:"Comportement", nl:"Gedrag", en:"Behaviour", es:"Comportamiento" },
    pCatCongrats:     { fr:"Félicitation", nl:"Felicitatie", en:"Congratulations", es:"Felicitación" },
    pGameTitle:       { fr:"Hourouf Aventure", nl:"Hourouf Avontuur", en:"Hourouf Adventure", es:"Aventura Hourouf" },
    pGameStreak:      { fr:"jours de suite", nl:"dagen op rij", en:"days in a row", es:"días seguidos" },
    pPhotoTitle:      { fr:"Photo de mon enfant", nl:"Foto van mijn kind", en:"My child's photo", es:"Foto de mi hijo/a" },
    pPhotoHint:       { fr:"Elle s'affiche dans l'espace de votre enfant, entourée de fleurs. Elle reste privée, visible uniquement dans votre famille.", nl:"Ze verschijnt in de ruimte van uw kind, omringd door bloemen. Ze blijft privé, alleen zichtbaar binnen uw gezin.", en:"It appears in your child's space, surrounded by flowers. It stays private, visible only within your family.", es:"Aparece en el espacio de su hijo/a, rodeada de flores. Es privada y solo visible en su familia." },
    pPhotoChoose:     { fr:"Choisir une photo", nl:"Een foto kiezen", en:"Choose a photo", es:"Elegir una foto" },
    pPhotoRemove:     { fr:"Retirer la photo", nl:"Foto verwijderen", en:"Remove photo", es:"Quitar la foto" },
    pPhotoSaved:      { fr:"Photo enregistrée !", nl:"Foto opgeslagen!", en:"Photo saved!", es:"¡Foto guardada!" },
    welcomeChild:     { fr:"Bienvenue", nl:"Welkom", en:"Welcome", es:"Bienvenido/a" },
    surahLoadError:   { fr:"Impossible de charger la sourate", nl:"De soera kon niet geladen worden", en:"The surah could not be loaded", es:"No se pudo cargar la sura" },
    prTitle:          { fr:"Enregistrements de votre enfant", nl:"Opnames van uw kind", en:"Your child's recordings", es:"Grabaciones de su hijo/a" },
    prIntro:          { fr:"Écoutez les enregistrements, puis choisissez ceux à transmettre au professeur. Rien n'est envoyé au professeur sans votre accord.", nl:"Beluister de opnames en kies welke u naar de leerkracht doorstuurt. Niets gaat naar de leerkracht zonder uw akkoord.", en:"Listen to the recordings, then choose which ones to pass on to the teacher. Nothing reaches the teacher without your consent.", es:"Escuche las grabaciones y elija cuáles enviar al profesor. Nada llega al profesor sin su consentimiento." },
    prForward:        { fr:"Transmettre au professeur", nl:"Doorsturen naar de leerkracht", en:"Send to the teacher", es:"Enviar al profesor" },
    prForwarded:      { fr:"Transmis au professeur", nl:"Doorgestuurd naar de leerkracht", en:"Sent to the teacher", es:"Enviado al profesor" },
    prNone:           { fr:"Aucun enregistrement en attente.", nl:"Geen opnames in afwachting.", en:"No recordings waiting.", es:"No hay grabaciones pendientes." },
    prConfirmDelete:  { fr:"Supprimer définitivement cet enregistrement ?", nl:"Deze opname definitief verwijderen?", en:"Delete this recording permanently?", es:"¿Eliminar definitivamente esta grabación?" },
    recSendError:     { fr:"Échec de l'envoi, réessayez", nl:"Verzenden mislukt, probeer opnieuw", en:"Sending failed, try again", es:"Error al enviar, inténtelo de nuevo" },
    noRecordingsYet:  { fr:"Aucun enregistrement pour l'instant", nl:"Nog geen opnames", en:"No recordings yet", es:"Aún no hay grabaciones" },
    reviewed:         { fr:"Écouté", nl:"Beluisterd", en:"Reviewed", es:"Revisado" },
    markReviewed:     { fr:"Marquer comme écouté", nl:"Markeren als beluisterd", en:"Mark as reviewed", es:"Marcar como revisado" },
    recTooLong:       { fr:"Enregistrement trop long, refaites un extrait plus court", nl:"Opname te lang, maak een kortere opname", en:"Recording too long, make a shorter one", es:"Grabación demasiado larga, hazla más corta" },
    recAutoStopped:   { fr:"Enregistrement arrêté automatiquement (durée maximale atteinte)", nl:"Opname automatisch gestopt (maximale duur bereikt)", en:"Recording stopped automatically (maximum duration reached)", es:"Grabación detenida automáticamente (duración máxima alcanzada)" },
    delete:           { fr:"Supprimer", nl:"Verwijderen", en:"Delete", es:"Eliminar" },
    confirmDeleteRecording: { fr:"Supprimer cet enregistrement ?", nl:"Deze opname verwijderen?", en:"Delete this recording?", es:"¿Eliminar esta grabación?" },
    noMessagesYet:    { fr:"Aucun message pour le moment, commencez la conversation ✍️", nl:"Nog geen berichten, begin het gesprek ✍️", en:"No messages yet, start the conversation ✍️", es:"Aún no hay mensajes, empieza la conversación ✍️" },
    noAnnouncementsYet: { fr:"Aucune annonce pour le moment", nl:"Nog geen mededelingen", en:"No announcements yet", es:"Aún no hay anuncios" },
    forTeachers:      { fr:"pour les professeurs", nl:"voor leerkrachten", en:"for teachers", es:"para profesores" },
    forParents:       { fr:"pour les parents", nl:"voor ouders", en:"for parents", es:"para padres" },
    chooseTeacher:    { fr:"Choisir un professeur", nl:"Kies een leerkracht", en:"Choose a teacher", es:"Elige un profesor" },
    chooseStudent:    { fr:"Choisir un élève", nl:"Kies een leerling", en:"Choose a student", es:"Elige un alumno" },
    confirmDeleteAnn: { fr:"Supprimer cette annonce ?", nl:"Deze mededeling verwijderen?", en:"Delete this announcement?", es:"¿Eliminar este anuncio?" },
    tooFewStudentsForDifficulty: { fr:"trop peu d'élèves pour une analyse fiable", nl:"te weinig leerlingen voor een betrouwbare analyse", en:"too few students for a reliable analysis", es:"muy pocos alumnos para un análisis fiable" },
    noCommonDifficulty: { fr:"Bravo, aucune difficulté commune détectée pour l'instant", nl:"Goed zo, momenteel geen gemeenschappelijk probleem gevonden", en:"Well done, no common difficulty detected right now", es:"Bien hecho, no se detecta ninguna dificultad común por ahora" },
    statStudents:     { fr:"Élèves", nl:"Leerlingen", en:"Students", es:"Alumnos" },
    statAvgProgress:  { fr:"Progression moyenne", nl:"Gemiddelde voortgang", en:"Average progress", es:"Progreso medio" },
    statFinished:     { fr:"Terminés", nl:"Voltooid", en:"Completed", es:"Completados" },
    statQuiz:         { fr:"Quiz", nl:"Quiz", en:"Quiz", es:"Cuestionarios" },
    statStudentsTotal:{ fr:"Élèves total", nl:"Totaal leerlingen", en:"Total students", es:"Total de alumnos" },
    statTotalAbsences:{ fr:"Total absences", nl:"Totaal afwezigheden", en:"Total absences", es:"Total de ausencias" },
    statRegistered:   { fr:"Élèves inscrits", nl:"Ingeschreven leerlingen", en:"Registered students", es:"Alumnos inscritos" },
    statConnected:    { fr:"Déjà connectés", nl:"Al ingelogd", en:"Already logged in", es:"Ya conectados" },
    statNotConnected: { fr:"Pas encore connectés", nl:"Nog niet ingelogd", en:"Not yet logged in", es:"Aún no conectados" },
    statCourseDays:   { fr:"Jours de cours", nl:"Lesdagen", en:"Course days", es:"Días de clase" },
    statStudentsConcerned: { fr:"Élèves concernés", nl:"Betrokken leerlingen", en:"Students concerned", es:"Alumnos afectados" },
    noStudentYet:     { fr:"Aucun élève", nl:"Geen leerling", en:"No student", es:"Ningún alumno" },
    noTeacherYet:     { fr:"Aucun professeur", nl:"Geen leerkracht", en:"No teacher", es:"Ningún profesor" },
    noStudentInClass: { fr:"Aucun élève dans cette classe", nl:"Geen leerling in deze klas", en:"No student in this class", es:"Ningún alumno en esta clase" },
    noMessageYet:     { fr:"Aucun message pour le moment", nl:"Nog geen bericht", en:"No message yet", es:"Aún no hay mensajes" },
    posIsolated:      { fr:"Isolée", nl:"Los", en:"Isolated", es:"Aislada" },
    posInitial:       { fr:"Début", nl:"Begin", en:"Start", es:"Inicio" },
    posMedial:        { fr:"Milieu", nl:"Midden", en:"Middle", es:"Medio" },
    posFinal:         { fr:"Fin", nl:"Einde", en:"End", es:"Final" },
    harakatBasic:     { fr:"Voyelles brèves et soukoun", nl:"Korte klinkers en sukun", en:"Short vowels and sukun", es:"Vocales breves y sukun" },
    harakatMadd:      { fr:"Voyelles longues : lettres de prolongation (حروف المدّ)", nl:"Lange klinkers: verlengletters (حروف المدّ)", en:"Long vowels: lengthening letters (حروف المدّ)", es:"Vocales largas: letras de prolongación (حروف المدّ)" },
    harakatMaddNote:  { fr:"ا, و et ي allongent la voyelle : بَا se lit bā (deux temps), plus long que بَ (ba)", nl:"ا, و en ي verlengen de klinker: بَا lees je als bā (twee tellen), langer dan بَ (ba)", en:"ا, و and ي lengthen the vowel: بَا is read bā (two beats), longer than بَ (ba)", es:"ا, و y ي alargan la vocal: بَا se lee bā (dos tiempos), más largo que بَ (ba)" },
    harakatAdvanced:  { fr:"Avancé : chadda et tanwin", nl:"Gevorderd: shadda en tanwin", en:"Advanced: shadda and tanwin", es:"Avanzado: shadda y tanwin" },
    seriesTitle:      { fr:"Lecture en série", nl:"Reeks afspelen", en:"Syllable series", es:"Lectura en serie" },
    seriesLetters:    { fr:"Lettres", nl:"Letters", en:"Letters", es:"Letras" },
    seriesCurrent:    { fr:"Lettre choisie", nl:"Gekozen letter", en:"Chosen letter", es:"Letra elegida" },
    seriesAll:        { fr:"Tout l'alphabet", nl:"Heel het alfabet", en:"Whole alphabet", es:"Todo el alfabeto" },
    seriesCustom:     { fr:"Mon choix", nl:"Mijn keuze", en:"My choice", es:"Mi elección" },
    seriesMoves:      { fr:"Voyelles", nl:"Klinkers", en:"Vowels", es:"Vocales" },
    seriesOrder:      { fr:"Ordre", nl:"Volgorde", en:"Order", es:"Orden" },
    seriesByLetter:   { fr:"Lettre par lettre", nl:"Letter per letter", en:"Letter by letter", es:"Letra por letra" },
    seriesByMove:     { fr:"Voyelle par voyelle", nl:"Klinker per klinker", en:"Vowel by vowel", es:"Vocal por vocal" },
    seriesSpeed:      { fr:"Vitesse", nl:"Snelheid", en:"Speed", es:"Velocidad" },
    hqTitle:          { fr:"Quelle syllabe entends-tu ?", nl:"Welke lettergreep hoor je?", en:"Which syllable do you hear?", es:"¿Qué sílaba oyes?" },
    hqLevel:          { fr:"Choisis ton niveau", nl:"Kies je niveau", en:"Choose your level", es:"Elige tu nivel" },
    hqLevel1:         { fr:"Niveau 1 : a · u · i", nl:"Niveau 1: a · u · i", en:"Level 1: a · u · i", es:"Nivel 1: a · u · i" },
    hqLevel2:         { fr:"Niveau 2 : + soukoun et voyelles longues", nl:"Niveau 2: + soekoen en lange klinkers", en:"Level 2: + sukun and long vowels", es:"Nivel 2: + sukún y vocales largas" },
    hqLevel3:         { fr:"Niveau 3 : tout (+ chadda et tanwin)", nl:"Niveau 3: alles (+ sjadda en tanwien)", en:"Level 3: everything (+ shadda and tanwin)", es:"Nivel 3: todo (+ shadda y tanwín)" },
    hqListen:         { fr:"Réécouter", nl:"Opnieuw luisteren", en:"Listen again", es:"Volver a escuchar" },
    hkMastered:       { fr:"Voyelles maîtrisées", nl:"Beheerste klinkers", en:"Vowels mastered", es:"Vocales dominadas" },
    hkWeak:           { fr:"À revoir", nl:"Te herhalen", en:"To review", es:"Para repasar" },
    hkCatShort:       { fr:"a · u · i", nl:"a · u · i", en:"a · u · i", es:"a · u · i" },
    hkCatSukun:       { fr:"Soukoun", nl:"Soekoen", en:"Sukun", es:"Sukún" },
    hkCatMadd:        { fr:"Voyelles longues", nl:"Lange klinkers", en:"Long vowels", es:"Vocales largas" },
    hkCatShadda:      { fr:"Chadda", nl:"Sjadda", en:"Shadda", es:"Shadda" },
    hkCatTanwin:      { fr:"Tanwin", nl:"Tanwien", en:"Tanwin", es:"Tanwín" },
    statHarakat:      { fr:"Harakat (moyenne)", nl:"Harakat (gemiddeld)", en:"Harakat (average)", es:"Harakat (promedio)" },
    micTitle:         { fr:"Écoute-toi et compare", nl:"Luister naar jezelf en vergelijk", en:"Listen to yourself and compare", es:"Escúchate y compara" },
    micModel:         { fr:"Modèle", nl:"Voorbeeld", en:"Model", es:"Modelo" },
    micRecord:        { fr:"M'enregistrer", nl:"Mezelf opnemen", en:"Record myself", es:"Grabarme" },
    micStop:          { fr:"Arrêter", nl:"Stoppen", en:"Stop", es:"Detener" },
    micMine:          { fr:"Ma voix", nl:"Mijn stem", en:"My voice", es:"Mi voz" },
    micCompare:       { fr:"Comparer", nl:"Vergelijken", en:"Compare", es:"Comparar" },
    micPrivacy:       { fr:"Ton enregistrement reste sur cet appareil : il n'est envoyé nulle part et s'efface tout seul.", nl:"Je opname blijft op dit toestel: ze wordt nergens naartoe gestuurd en wordt vanzelf gewist.", en:"Your recording stays on this device: it is never sent anywhere and is deleted automatically.", es:"Tu grabación se queda en este dispositivo: no se envía a ninguna parte y se borra sola." },
    micDenied:        { fr:"Le micro n'est pas autorisé. Autorise-le dans ton navigateur (icône 🔒 ou 🎤 à côté de l'adresse).", nl:"De microfoon is niet toegestaan. Sta hem toe in je browser (🔒- of 🎤-icoon naast het adres).", en:"The microphone is not allowed. Allow it in your browser (🔒 or 🎤 icon next to the address).", es:"El micrófono no está autorizado. Autorízalo en tu navegador (icono 🔒 o 🎤 junto a la dirección)." },
    micUnsupported:   { fr:"Ce navigateur ne permet pas de s'enregistrer.", nl:"Deze browser kan niet opnemen.", en:"This browser cannot record.", es:"Este navegador no permite grabar." },
    voiceLabel:       { fr:"Voix", nl:"Stem", en:"Voice", es:"Voz" },
    wordTitle:        { fr:"Le mot formé", nl:"Het gevormde woord", en:"The word you built", es:"La palabra formada" },
    wordChain:        { fr:"Lecture liée (enregistrements)", nl:"Verbonden lezen (opnames)", en:"Linked reading (recordings)", es:"Lectura ligada (grabaciones)" },
    wordNatural:      { fr:"Lecture naturelle (voix de synthèse)", nl:"Natuurlijk lezen (computerstem)", en:"Natural reading (synthetic voice)", es:"Lectura natural (voz sintética)" },
    wordNoVoice:      { fr:"Ce navigateur n'a pas de voix arabe : le mot a été lu avec les enregistrements. Pour la lecture naturelle, ouvre l'appli dans Microsoft Edge (ordinateur) ou sur un téléphone / une tablette.", nl:"Deze browser heeft geen Arabische stem: het woord werd met de opnames gelezen. Voor natuurlijk lezen: open de app in Microsoft Edge (computer) of op een telefoon / tablet.", en:"This browser has no Arabic voice: the word was read with the recordings. For natural reading, open the app in Microsoft Edge (computer) or on a phone / tablet.", es:"Este navegador no tiene voz árabe: la palabra se leyó con las grabaciones. Para la lectura natural, abre la app en Microsoft Edge (ordenador) o en un teléfono / tableta." },
    composeSpace:     { fr:"Espace (nouveau mot)", nl:"Spatie (nieuw woord)", en:"Space (new word)", es:"Espacio (nueva palabra)" },
    speedVeryFast:    { fr:"Très rapide", nl:"Heel snel", en:"Very fast", es:"Muy rápido" },
    seriesCompose:    { fr:"Composer ma série", nl:"Mijn reeks samenstellen", en:"Build my series", es:"Crear mi serie" },
    composeHint:      { fr:"Choisis une lettre, puis touche une voyelle pour ajouter la syllabe. Touche une syllabe de la série pour l'enlever.", nl:"Kies een letter en tik dan op een klinker om de lettergreep toe te voegen. Tik op een lettergreep in de reeks om ze te verwijderen.", en:"Pick a letter, then tap a vowel to add the syllable. Tap a syllable in the series to remove it.", es:"Elige una letra y toca una vocal para añadir la sílaba. Toca una sílaba de la serie para quitarla." },
    composeLetter:    { fr:"1. Choisis la lettre", nl:"1. Kies de letter", en:"1. Pick the letter", es:"1. Elige la letra" },
    composeVowel:     { fr:"2. Touche la voyelle pour ajouter", nl:"2. Tik op de klinker om toe te voegen", en:"2. Tap the vowel to add", es:"2. Toca la vocal para añadir" },
    composeUndo:      { fr:"Annuler la dernière", nl:"Laatste ongedaan maken", en:"Undo last", es:"Deshacer la última" },
    composeClear:     { fr:"Tout effacer", nl:"Alles wissen", en:"Clear all", es:"Borrar todo" },
    speedFast:        { fr:"Rapide", nl:"Snel", en:"Fast", es:"Rápido" },
    speedNormal:      { fr:"Normal", nl:"Normaal", en:"Normal", es:"Normal" },
    speedSlow:        { fr:"Lent", nl:"Traag", en:"Slow", es:"Lento" },
    speedEcho:        { fr:"Répète après moi", nl:"Zeg het na", en:"Repeat after me", es:"Repite después de mí" },
    seriesLoop:       { fr:"En boucle", nl:"Herhalen", en:"Loop", es:"En bucle" },
    seriesPlay:       { fr:"Écouter la série", nl:"Reeks beluisteren", en:"Play the series", es:"Escuchar la serie" },
    seriesPause:      { fr:"Pause", nl:"Pauze", en:"Pause", es:"Pausa" },
    seriesResume:     { fr:"Reprendre", nl:"Hervatten", en:"Resume", es:"Reanudar" },
    seriesStop:       { fr:"Arrêter", nl:"Stoppen", en:"Stop", es:"Detener" },
    seriesDone:       { fr:"Bravo, série terminée !", nl:"Bravo, reeks afgelopen!", en:"Well done, series finished!", es:"¡Bravo, serie terminada!" },
    seriesEmpty:      { fr:"Choisis au moins une lettre et une voyelle", nl:"Kies minstens één letter en één klinker", en:"Choose at least one letter and one vowel", es:"Elige al menos una letra y una vocal" },
    seriesEchoHint:   { fr:"Après chaque syllabe, l'appli attend que tu la répètes à voix haute", nl:"Na elke lettergreep wacht de app tot je ze hardop herhaalt", en:"After each syllable, the app waits for you to repeat it aloud", es:"Después de cada sílaba, la app espera a que la repitas en voz alta" },
    seriesLocked:     { fr:"Option premium", nl:"Premium-optie", en:"Premium option", es:"Opción premium" },
    seriesLockedHint: { fr:"Fais défiler automatiquement des séries de syllabes (بَ بُ بِ، تَ تُ تِ…) à la vitesse de ton choix. Disponible avec l'abonnement premium.", nl:"Laat reeksen lettergrepen (بَ بُ بِ، تَ تُ تِ…) automatisch afspelen op jouw tempo. Beschikbaar met het premium-abonnement.", en:"Automatically play series of syllables (بَ بُ بِ، تَ تُ تِ…) at the speed you choose. Available with the premium subscription.", es:"Reproduce automáticamente series de sílabas (بَ بُ بِ، تَ تُ تِ…) a la velocidad que elijas. Disponible con la suscripción premium." },
    harakatHint:      { fr:"Touche une case pour entendre sa prononciation", nl:"Tik op een vakje om de uitspraak te horen", en:"Tap a tile to hear how it sounds", es:"Toca una casilla para oír su pronunciación" },
    harakatAlifNote:  { fr:"L'alif est une lettre de prolongation : on le travaille avec la hamza", nl:"De alif is een verlengletter: we oefenen hem met de hamza", en:"Alif is a lengthening letter: we practise it with the hamza", es:"El alif es una letra de prolongación: se practica con la hamza" },
    harakatNonConnector: { fr:"Cette lettre ne se lie pas à la suivante : elle n'a que 2 formes", nl:"Deze letter verbindt niet met de volgende: ze heeft maar 2 vormen", en:"This letter does not join the next one: it has only 2 forms", es:"Esta letra no se une a la siguiente: solo tiene 2 formas" },
    harakatTanwinNote:{ fr:"Le tanwin se place uniquement en fin de mot", nl:"De tanwin staat alleen aan het einde van een woord", en:"Tanwin only appears at the end of a word", es:"El tanwin solo aparece al final de la palabra" },
    schoolMessages:   { fr:"Messages de l'école", nl:"Berichten van de school", en:"School messages", es:"Mensajes de la escuela" },
    dirAnnouncements: { fr:"Annonces de la direction", nl:"Mededelingen van de directie", en:"Announcements from the principal", es:"Anuncios de la dirección" },
    dirDiscussion:    { fr:"Discussion avec la direction", nl:"Gesprek met de directie", en:"Discussion with the principal", es:"Conversación con la dirección" },
};

// Petit helper pour les textes bilingues générés dynamiquement en JS (hors boutons/onglets statiques).
// Retourne "arabe / traduction" si une langue est choisie pour l'école, sinon juste l'arabe.
// Variante pour du HTML : la traduction est isolée (<bdi>) pour que l'ordre arabe / latin reste correct
function biH(arText, key) {
    const t = DYNAMIC_I18N[key];
    return (currentUILang && t && t[currentUILang]) ? `${arText} / <bdi>${t[currentUILang]}</bdi>` : arText;
}
function bi(arText, key) {
    const t = DYNAMIC_I18N[key];
    return (currentUILang && t && t[currentUILang]) ? `${arText} / ${t[currentUILang]}` : arText;
}

// Applique la langue secondaire figée de l'école (uiLang: "" | "fr" | "nl" | "en" | "es") aux noms de fonctionnalités.
// L'arabe reste TOUJOURS affiché (élève, professeur, directeur) ; la langue choisie s'ajoute à côté.
// Traduction des PLACEHOLDERS de champs de saisie (élément → texte arabe + langue choisie)
const PLACEHOLDER_I18N = {
    "stu-firstname":     { ar:"الاسم الأول", fr:"Prénom",   nl:"Voornaam",  en:"First name", es:"Nombre" },
    "stu-lastname":      { ar:"اسم العائلة", fr:"Nom",      nl:"Achternaam",en:"Last name",  es:"Apellido" },
    "sa-class-name":     { ar:"اسم الفصل (مثال: CP-A)", fr:"Nom de la classe (ex: CP-A)", nl:"Naam van de klas (bv. CP-A)", en:"Class name (e.g. CP-A)", es:"Nombre de la clase (ej. CP-A)" },
    "sa-teacher-name":   { ar:"اسم المعلم", fr:"Nom du professeur", nl:"Naam van de leerkracht", en:"Teacher's name", es:"Nombre del profesor" },
    "ex-word":           { ar:"كلمة يجب كتابتها (مثال: بَطَّة)", fr:"Mot à écrire (ex: بَطَّة)", nl:"Te schrijven woord (bv. بَطَّة)", en:"Word to write (e.g. بَطَّة)", es:"Palabra a escribir (ej. بَطَّة)" },
    "ex-free-text":      { ar:"تعليمة حرة (مثال: تتبّع حرف ب ثلاث مرات بدءًا من النقطة)", fr:"Consigne libre (ex: Trace la lettre ب trois fois en commençant par le point)", nl:"Vrije instructie (bv. Trek de letter ب drie keer, begin bij het punt)", en:"Free instruction (e.g. Trace the letter ب three times starting from the dot)", es:"Instrucción libre (ej. Traza la letra ب tres veces empezando por el punto)" },
    "msg-text":          { ar:"اكتب رسالتك هنا...", fr:"Écrivez votre message ici...", nl:"Schrijf hier uw bericht...", en:"Write your message here...", es:"Escriba su mensaje aquí..." },
    "parent-thread-input": { ar:"اكتب رسالتك هنا...", fr:"Écrivez votre message ici...", nl:"Schrijf hier uw bericht...", en:"Write your message here...", es:"Escriba su mensaje aquí..." },
    "ann-compose-text":       { ar:"اكتب إعلانك هنا...", fr:"Votre annonce...", nl:"Uw mededeling...", en:"Your announcement...", es:"Su anuncio..." },
    "dir-thread-input-teacher": { ar:"اكتب رسالتك هنا...", fr:"Votre message...", nl:"Uw bericht...", en:"Your message...", es:"Su mensaje..." },
    "dir-thread-input-parent":  { ar:"اكتب رسالتك هنا...", fr:"Votre message...", nl:"Uw bericht...", en:"Your message...", es:"Su mensaje..." },
    "teacher-thread-input":     { ar:"اكتب رسالتك هنا...", fr:"Votre message...", nl:"Uw bericht...", en:"Your message...", es:"Su mensaje..." },
};

// Applique la traduction des placeholders selon la langue de l'école (rappelle currentUILang)
function applyPlaceholderTranslations() {
    Object.entries(PLACEHOLDER_I18N).forEach(([id, data]) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.placeholder = currentUILang && data[currentUILang] ? `${data.ar} / ${data[currentUILang]}` : data.ar;
    });
}

// Traduction des options des listes déroulantes (arabe + langue de l'école)
const OPTION_I18N = {
    "autowrite-form-select": {
        "0": { e:"🔵", ar:"أول الكلمة", fr:"Début du mot", nl:"Begin van het woord", en:"Start of the word", es:"Inicio de la palabra" },
        "1": { e:"🟢", ar:"وسط الكلمة", fr:"Milieu du mot", nl:"Midden van het woord", en:"Middle of the word", es:"Medio de la palabra" },
        "2": { e:"🟠", ar:"آخر الكلمة (متصلة)", fr:"Fin (attachée)", nl:"Einde (verbonden)", en:"End (joined)", es:"Final (unida)" },
        "3": { e:"🟣", ar:"آخر الكلمة (منفصلة)", fr:"Fin (isolée)", nl:"Einde (los)", en:"End (separate)", es:"Final (aislada)" },
    },
    "msg-category": {
        "general":      { e:"📋", ar:"عام", fr:"Général", nl:"Algemeen", en:"General", es:"General" },
        "absence":      { e:"📅", ar:"غياب", fr:"Absence", nl:"Afwezigheid", en:"Absence", es:"Ausencia" },
        "conduite":     { e:"⚠️", ar:"سلوك", fr:"Comportement", nl:"Gedrag", en:"Behaviour", es:"Comportamiento" },
        "felicitation": { e:"🌟", ar:"تهنئة", fr:"Félicitation", nl:"Felicitatie", en:"Congratulations", es:"Felicitación" },
    },
};
function applyOptionTranslations() {
    Object.entries(OPTION_I18N).forEach(([id, opts]) => {
        const sel = document.getElementById(id); if (!sel) return;
        [...sel.options].forEach(o => {
            const t = opts[o.value]; if (!t) return;
            o.textContent = `${t.e} ${t.ar}` + (currentUILang && t[currentUILang] ? ` / ${t[currentUILang]}` : "");
        });
    });
}
function applyFeatureTranslations(uiLang) {
    currentUILang = uiLang || "";
    Object.entries(FEATURE_I18N).forEach(([id, data]) => {
        const el = document.getElementById(id);
        const labelSpan = el ? el.querySelector(".tab-label") : null;
        if (!labelSpan) return;
        const prefix = data.emoji ? `<span class="tab-dot">${data.emoji}</span> ` : "";
        labelSpan.innerHTML = uiLang && data[uiLang]
            ? `${prefix}${data.ar}<span class="tab-sep"> / </span><bdi>${data[uiLang]}</bdi>`
            : `${prefix}${data.ar}`;
    });
    applyPlaceholderTranslations();
    applyOptionTranslations();
    try { wlRenderTexts(); helpRenderFab(); } catch (e) {} // pas encore prêts au tout premier chargement
}


function applySchoolBranding(school) {
    const url = school?.logoUrl?.trim();
    // En-tête élève : remplace l'emoji 🌙 par le logo si défini
    const stuImg = document.getElementById("header-logo-img");
    const stuEmoji = document.getElementById("header-logo-emoji");
    if (stuImg && stuEmoji) {
        if (url) { stuImg.src = url; stuImg.classList.remove("hidden"); stuEmoji.classList.add("hidden"); }
        else { stuImg.classList.add("hidden"); stuEmoji.classList.remove("hidden"); }
    }
    // En-tête professeur
    const teachImg = document.getElementById("teacher-logo-img");
    if (teachImg) { if (url) { teachImg.src = url; teachImg.classList.remove("hidden"); } else teachImg.classList.add("hidden"); }
    // En-tête directeur
    const saImg = document.getElementById("sa-logo-img");
    if (saImg) { if (url) { saImg.src = url; saImg.classList.remove("hidden"); } else saImg.classList.add("hidden"); }
}

window.saPreviewLogo = () => {
    const url = document.getElementById("sa-logo-url").value.trim();
    const preview = document.getElementById("sa-logo-preview");
    const placeholder = document.getElementById("sa-logo-placeholder");
    if (url) {
        preview.src = url;
        preview.style.display = "inline-block";
        placeholder.style.display = "none";
        preview.onerror = () => { preview.style.display = "none"; placeholder.style.display = "flex"; };
    } else {
        preview.style.display = "none";
        placeholder.style.display = "flex";
    }
};

// ✅ Upload direct depuis l'appareil, sans passer par un hébergeur d'images externe (imgur, etc.).
// L'image est redimensionnée et compressée dans le navigateur (max 300×300px) avant d'être
// enregistrée directement dans Firestore — un logo reste largement sous la limite de 1 Mo par document.
// Jeton de requête : si l'utilisateur relance un import avant la fin du précédent (ou si un
// ancien traitement finit "en retard"), seul le tout DERNIER résultat est appliqué — les autres
// sont ignorés silencieusement, pour ne jamais laisser un ancien logo écraser le nouveau.
let logoUploadToken = 0;

window.saHandleLogoFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (isDemoMode) { alert("🎬 Mode démo : modification désactivée."); event.target.value = ""; return; }

    const myToken = ++logoUploadToken;
    const status = document.getElementById("sa-logo-file-status");
    status.textContent = "⏳ " + (currentUILang === "nl" ? "Bezig met verwerken..." : "Traitement en cours...");

    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = async () => {
            if (myToken !== logoUploadToken) return; // un import plus récent a pris le relais
            const MAX = 300;
            let { width, height } = img;
            if (width > height) { if (width > MAX) { height = Math.round(height * MAX / width); width = MAX; } }
            else { if (height > MAX) { width = Math.round(width * MAX / height); height = MAX; } }
            const canvas = document.createElement("canvas");
            canvas.width = width; canvas.height = height;
            canvas.getContext("2d").drawImage(img, 0, 0, width, height);
            const dataUrl = canvas.toDataURL("image/jpeg", 0.85);

            try {
                await setDoc(doc(db, "ecoles", currentSchoolId), { logoUrl: dataUrl }, { merge: true });
                if (myToken !== logoUploadToken) return; // vérifié à nouveau après l'écriture (async)
                applySchoolBranding({ logoUrl: dataUrl });
                const preview = document.getElementById("sa-logo-preview");
                preview.onerror = null; // retire tout ancien gestionnaire d'erreur laissé par saPreviewLogo()
                preview.src = dataUrl;
                preview.style.display = "inline-block";
                document.getElementById("sa-logo-placeholder").style.display = "none";
                // Garde le champ "lien externe" synchronisé, pour qu'il ne montre jamais une valeur périmée
                const urlInput = document.getElementById("sa-logo-url");
                if (urlInput) urlInput.value = dataUrl;
                status.textContent = "✅ " + bi("تمّ حفظ الشعار", "logoSaved");
            } catch (err) {
                if (myToken === logoUploadToken) {
                    status.textContent = "❌ " + bi("خطأ في الحفظ", "saveError");
                }
            }
        };
        img.onerror = () => { if (myToken === logoUploadToken) status.textContent = "❌ " + bi("صورة غير صالحة", "badImage"); };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
};

window.saSaveLogo = async () => {
    if (isDemoMode) { alert("🎬 Mode démo : modification désactivée."); return; }
    const url = document.getElementById("sa-logo-url").value.trim();
    try {
        await setDoc(doc(db, "ecoles", currentSchoolId), { logoUrl: url }, { merge: true });
        applySchoolBranding({ logoUrl: url });
        alert("✅ Logo enregistré ! Il apparaîtra pour vos élèves et professeurs dès leur prochaine connexion.");
    } catch (e) {
        alert("❌ Erreur lors de l'enregistrement. Vérifiez le lien et réessayez.");
    }
};

// ✅ Résout le code d'école saisi par l'élève en schoolId réel, sans jamais exposer
// la liste des autres écoles (contrairement à l'ancienne liste déroulante).
// 🏫 Affiche le logo de l'école en grand plan, juste après la saisie du code, avec un effet
// d'apparition marquant — puis remplace définitivement l'icône lune de l'écran d'accueil.
// 💐 Logo / photo de l'école agrandi(e), entouré(e) d'une couronne de fleurs ronde
function logoWreathHtml(url, size) {
    const flowers = ["🌸", "🌼", "🌷", "🌺", "🌸", "🌼", "🌷", "🌺", "🌸", "🌼", "🌷", "🌺", "🌸", "🌼"];
    const n = flowers.length;
    return `<div class="logo-wreath logo-wreath-${size}">
        ${flowers.map((f, i) => `<span class="wreath-flower" style="--a:${(360 / n) * i}deg;--d:${(i % 3) * 0.15}s">${f}</span>`).join("")}
        ${[0, 1, 2, 3, 4, 5, 6].map(i => `<span class="wreath-leaf" style="--a:${(360 / 7) * i + 13}deg">🍃</span>`).join("")}
        <img src="${url}" alt="logo" class="wreath-img">
    </div>`;
}

// ============================================================
//  🔔 SON DE RÉVÉLATION DU LOGO (surprise + élévation)
//  Sons fabriqués directement par le navigateur (aucun fichier à télécharger).
//  Le directeur choisit le son dans ⚙️ Paramètres ; il est enregistré dans l'école (revealSound).
// ============================================================
const REVEAL_SOUNDS = {
    envol:      { e:"✨", ar:"تحليق سحري",  fr:"Envol magique",  nl:"Magische vlucht", en:"Magic lift-off", es:"Vuelo mágico" },
    harpe:      { e:"🎼", ar:"قيثارة",      fr:"Harpe",          nl:"Harp",            en:"Harp",           es:"Arpa" },
    fanfare:    { e:"🎺", ar:"احتفال",      fr:"Fanfare douce",  nl:"Zachte fanfare",  en:"Gentle fanfare", es:"Fanfarria suave" },
    clochettes: { e:"🔔", ar:"أجراس صغيرة", fr:"Clochettes",     nl:"Belletjes",       en:"Little bells",   es:"Campanillas" },
    darbouka:   { e:"🥁", ar:"دربوكة",      fr:"Darbouka",       nl:"Darboeka",        en:"Darbuka",        es:"Darbuka" },
    aucun:      { e:"🔇", ar:"بدون صوت",    fr:"Sans son",       nl:"Geen geluid",     en:"No sound",       es:"Sin sonido" },
};
const REVEAL_SOUND_DEFAULT = "envol";

function _tone(ctx, out, { f, f2, t, d, type = "sine", v = 0.25, a = 0.01 }) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.05);
}
function _noise(ctx, out, { t, d, v = 0.3, freq = 1000, q = 1 }) {
    const len = Math.floor(ctx.sampleRate * d), buf = ctx.createBuffer(1, len, ctx.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; flt.type = "bandpass"; flt.frequency.value = freq; flt.Q.value = q; g.gain.value = v;
    src.connect(flt); flt.connect(g); g.connect(out); src.start(t);
}
const midi = n => 440 * Math.pow(2, (n - 69) / 12);

function playRevealSound(name) {
    name = name || REVEAL_SOUND_DEFAULT;
    if (name === "aucun" || !REVEAL_SOUNDS[name]) return;
    let ctx; try { ctx = getAudioCtx(); } catch (e) { return; }
    const out = ctx.createGain(); out.gain.value = ({ envol: 1.4, harpe: 0.85, fanfare: 1.7, clochettes: 1.5, darbouka: 1.0 })[name] || 1; // volumes équilibrés
    // petit écho pour donner de l'espace (effet « élévation »)
    const dl = ctx.createDelay(), fb = ctx.createGain(); dl.delayTime.value = 0.16; fb.gain.value = 0.28;
    out.connect(ctx.destination); out.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(ctx.destination);
    const t0 = ctx.currentTime + 0.05;
    if (name === "envol") {
        // souffle qui monte + arpège scintillant
        _tone(ctx, out, { f: 220, f2: 1320, t: t0, d: 0.9, type: "sine", v: 0.12, a: 0.3 });
        _noise(ctx, out, { t: t0, d: 0.8, v: 0.08, freq: 2500, q: 0.7 });
        [72, 76, 79, 84, 88].forEach((n, i) => _tone(ctx, out, { f: midi(n), t: t0 + 0.35 + i * 0.09, d: 0.9, type: "triangle", v: 0.2 }));
        _tone(ctx, out, { f: midi(96), t: t0 + 0.85, d: 1.1, type: "sine", v: 0.08 });
    } else if (name === "harpe") {
        [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86].forEach((n, i) => _tone(ctx, out, { f: midi(n), t: t0 + i * 0.055, d: 1.1, type: "triangle", v: 0.18, a: 0.005 }));
        [72, 76, 79].forEach(n => _tone(ctx, out, { f: midi(n), t: t0 + 0.75, d: 1.4, type: "sine", v: 0.12 }));
    } else if (name === "fanfare") {
        const brass = (n, t, d, v = 0.13) => { _tone(ctx, out, { f: midi(n), t, d, type: "sawtooth", v: v * 0.5, a: 0.03 }); _tone(ctx, out, { f: midi(n), t, d, type: "triangle", v, a: 0.03 }); };
        brass(67, t0, 0.18); brass(72, t0 + 0.18, 0.18); brass(76, t0 + 0.36, 0.18);
        [72, 76, 79].forEach(n => brass(n, t0 + 0.56, 1.0, 0.11));
    } else if (name === "clochettes") {
        [84, 88, 91, 86, 89, 93, 96].forEach((n, i) => {
            const t = t0 + i * 0.1;
            _tone(ctx, out, { f: midi(n), t, d: 0.7, type: "sine", v: 0.16, a: 0.003 });
            _tone(ctx, out, { f: midi(n) * 2.76, t, d: 0.3, type: "sine", v: 0.04, a: 0.003 }); // harmonique de cloche
        });
    } else if (name === "darbouka") {
        const dum = t => { _tone(ctx, out, { f: 140, f2: 60, t, d: 0.35, type: "sine", v: 0.5, a: 0.003 }); };
        const tak = (t, v = 0.35) => _noise(ctx, out, { t, d: 0.09, v, freq: 3200, q: 1.2 });
        dum(t0); tak(t0 + 0.2); tak(t0 + 0.3, 0.25); dum(t0 + 0.45); tak(t0 + 0.6);
        [72, 76, 79, 84].forEach((n, i) => _tone(ctx, out, { f: midi(n), t: t0 + 0.75 + i * 0.07, d: 0.9, type: "triangle", v: 0.16 }));
    }
}
window.playRevealSound = playRevealSound;

function revealSoundLabel(key) {
    const s = REVEAL_SOUNDS[key]; if (!s) return key;
    return `${s.e} ${s.ar}` + (currentUILang && s[currentUILang] ? ` / ${s[currentUILang]}` : (currentUILang ? "" : ` · ${s.fr}`));
}
// Choix du son dans ⚙️ Paramètres (directeur)
function saRenderSoundChoice(current) {
    const box = document.getElementById("sa-sound-box"); if (!box) return;
    window._saRevealSound = current || REVEAL_SOUND_DEFAULT;
    box.innerHTML = Object.keys(REVEAL_SOUNDS).map(k => `
        <div class="snd-row${k === window._saRevealSound ? " on" : ""}" onclick="saPickRevealSound('${k}')">
            <span class="snd-radio"></span>
            <span class="snd-name">${revealSoundLabel(k)}</span>
            ${k !== "aucun" ? `<button class="snd-play" onclick="event.stopPropagation();playRevealSound('${k}')" title="▶">▶</button>` : ""}
        </div>`).join("");
}
window.saPickRevealSound = async (k) => {
    playRevealSound(k);
    saRenderSoundChoice(k);
    const st = document.getElementById("sa-sound-status");
    if (isDemoMode) { if (st) st.textContent = "🎬"; return; }
    try {
        await setDoc(doc(db, "ecoles", currentSchoolId), { revealSound: k }, { merge: true });
        if (st) st.textContent = "✅ " + bi("تمّ الحفظ", "soundSaved");
    } catch (e) { if (st) st.textContent = "❌"; }
};

function showSchoolLogoReveal(school) {
    const url = school?.logoUrl?.trim();
    if (!url) return; // pas de logo configuré pour cette école, rien à révéler

    // Remplace définitivement l'icône 🌙 en haut de l'écran d'accueil par le logo de l'école
    const mainLogo = document.getElementById("login-logo-main");
    if (mainLogo) {
        mainLogo.innerHTML = logoWreathHtml(url, "small");
    }

    // Grand plan temporaire, animé, par-dessus tout le reste
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;inset:0;z-index:10000;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(255,255,255,0.75);backdrop-filter:blur(4px);opacity:0;transition:opacity 0.35s";
    overlay.innerHTML = `
        <div class="wreath-pop">${logoWreathHtml(url, "big")}</div>
        <p style="margin-top:16px;font-size:22px;font-weight:900;color:#3D348B;text-align:center;padding:0 20px">${school.name || ""}</p>
    `;
    document.body.appendChild(overlay);
    try { playRevealSound(school.revealSound); } catch (e) {} // 🔔 son de surprise, en même temps que le logo
    requestAnimationFrame(() => {
        overlay.style.opacity = "1";
        overlay.querySelector(".wreath-pop").classList.add("in");
    });
    setTimeout(() => {
        overlay.style.opacity = "0";
        setTimeout(() => overlay.remove(), 400);
    }, 1800);
}

window.resolveSchoolCode = async () => {
    const codeInput = document.getElementById("student-school-code");
    const resultEl = document.getElementById("school-code-result");
    const hiddenSid = document.getElementById("student-school");
    const code = codeInput.value.trim().toUpperCase();
    hiddenSid.value = "";
    resultEl.style.display = "none";
    document.getElementById("student-class").innerHTML = '<option value="">-- اختر القسم --</option>';
    if (!code) return;

    const schools = await getSchools();
    const entry = Object.entries(schools).find(([, s]) => (s.code || "").toUpperCase() === code);

    if (!entry) {
        resultEl.textContent = "❌ رمز المدرسة غير صحيح";
        resultEl.style.color = "#e74c3c";
        resultEl.style.display = "block";
        return;
    }

    hiddenSid.value = entry[0];
    resultEl.textContent = `✅ ${entry[1].name} - ${entry[1].city}`;
    resultEl.style.color = "#27ae60";
    resultEl.style.display = "block";
    // ✅ Applique dès maintenant le logo et le bilinguisme (arabe + langue de l'école),
    // sans attendre la connexion complète — visible dès la saisie du code.
    applySchoolBranding(entry[1]);
    applyFeatureTranslations(entry[1]?.uiLang);
    showSchoolLogoReveal(entry[1]);
    await window.loadClasses();
    window.resetStudentSelect();
};

async function populateSchoolSelect(selId, placeholder) {
    const schools=await getSchools();
    const sel=document.getElementById(selId);
    if(!sel) return;
    sel.innerHTML=`<option value="">${placeholder}</option>`;
    Object.entries(schools).forEach(([id,s])=>sel.innerHTML+=`<option value="${id}">${s.name} - ${s.city}</option>`);
}

window.loginStudent = async () => {
    const sid=document.getElementById("student-school").value;
    const cid=document.getElementById("student-class").value;
    const code=document.getElementById("student-code").value.trim().toUpperCase();
    const selectedName=document.getElementById("student-name-select").value;
    const personalPin=document.getElementById("student-pin")?.value.trim();
    if(!sid||!cid||!code){showError("الرجاء تعبئة جميع الحقول");return;}
    if(!selectedName){showError("اختر اسمك من القائمة");return;}
    // Verify class code
    const schoolSnap=await getDoc(doc(db,"ecoles",sid));
    const schoolData=schoolSnap.data();
    const classData=schoolData?.classes?.[cid];
    if(!classData){showError("القسم غير موجود");return;}
    if(classData.code!==code){showError("رمز القسم غير صحيح ❌");return;}
    const accessError = checkSchoolAccessValid(schoolData);
    if (accessError) { showError(accessError); return; }
    // ✅ Vérifier le code personnel si activé
    const studentId=sid+"_"+cid+"_"+selectedName;
    const studentData=await getStudentData(studentId);
    if(studentData.pin) {
        if(!personalPin){showError("أدخل رمزك الشخصي 🔐");return;}
        if(studentData.pin!==personalPin){showError("الرمز الشخصي غير صحيح ❌");return;}
    }
    currentUser=studentId; currentRole="student"; currentSchoolId=sid; currentClassId=cid;
    wlRememberProfile("student", selectedName);
    document.getElementById("header-name").textContent=selectedName;
    applySchoolBranding(schoolData);
    currentOrgType = schoolData?.orgType || "school";
    applyFeatureTranslations(schoolData?.uiLang);
    showScreen("screen-menu");
    document.querySelectorAll(".tab-btn").forEach(b=>b.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach(t=>t.classList.add("hidden"));
    const learnBtn = document.querySelector('.tab-btn[onclick*="learn"]');
    const learnTab = document.getElementById("tab-learn");
    if(learnBtn) learnBtn.classList.add("active");
    if(learnTab) learnTab.classList.remove("hidden");
    window._lvlOpened = null;               // nouvelle connexion : on relit le niveau fixé par le professeur
    await window.showMenu();               // (passe par la lecture du niveau de l'élève et l'ouverture du bon niveau)
};

// ✅ Connexion parent : mêmes identifiants que l'élève (code école + classe + nom + PIN),
// mais ouvre une vue en lecture seule au lieu de l'application interactive.
window.loginParent = async () => {
    const sid=document.getElementById("student-school").value;
    const cid=document.getElementById("student-class").value;
    const code=document.getElementById("student-code").value.trim().toUpperCase();
    const selectedName=document.getElementById("student-name-select").value;
    const personalPin=document.getElementById("student-pin")?.value.trim();
    if(!sid||!cid||!code){showError("الرجاء تعبئة جميع الحقول");return;}
    if(!selectedName){showError("اختر اسم ابنك من القائمة");return;}
    const schoolSnap=await getDoc(doc(db,"ecoles",sid));
    const schoolData=schoolSnap.data();
    const classData=schoolData?.classes?.[cid];
    if(!classData){showError("القسم غير موجود");return;}
    if(classData.code!==code){showError("رمز القسم غير صحيح ❌");return;}
    const accessError = checkSchoolAccessValid(schoolData);
    if (accessError) { showError(accessError); return; }
    const studentId=sid+"_"+cid+"_"+selectedName;
    const studentData=await getStudentData(studentId);
    // 🔒 Le code parent est DIFFÉRENT du code élève, pour un contrôle et un suivi efficaces :
    // l'élève ne peut pas voir/deviner le code de son propre parent.
    if(!studentData.parentPin){showError("لا يوجد رمز خاص بولي الأمر بعد لهذا التلميذ. اطلب من المعلم إنشاءه 🔐");return;}
    if(!personalPin){showError("أدخل رمز ولي الأمر 🔐");return;}
    if(studentData.parentPin!==personalPin){showError("رمز ولي الأمر غير صحيح ❌");return;}
    currentUser=studentId; currentRole="parent"; currentSchoolId=sid; currentClassId=cid;
    wlRememberProfile("parent", selectedName);
    currentOrgType = schoolData?.orgType || "school";
    document.getElementById("parent-student-name").textContent = selectedName;
    const pht = document.getElementById("parent-header-title"); if (pht) pht.textContent = bi("متابعة ولي الأمر","parentSpace");
    // Logo de l'école dans l'en-tête parent
    const parentImg = document.getElementById("parent-logo-img");
    if (parentImg) { if (schoolData?.logoUrl) { parentImg.src = schoolData.logoUrl; parentImg.classList.remove("hidden"); } else parentImg.classList.add("hidden"); }
    showScreen("screen-parent");
    await loadParentDashboard(studentId, selectedName);
};

// Construit le tableau de bord en lecture seule pour le parent
async function loadParentDashboard(studentId, studentName) {
    const data = await getStudentData(studentId);
    const school = (await getDoc(doc(db,"ecoles",currentSchoolId))).data() || {};
    const pct = Math.round((data.learned?.length || 0) / lettres.length * 100);
    const qm = data.quranMemorized || {};
    const totalQuranAyahs = typeof SURAHS !== "undefined" ? SURAHS.reduce((a,s)=>a+s.ayahs,0) : 0;
    const memorizedAyahs = Object.values(qm).reduce((a,arr)=>a+(arr?.length||0),0);
    const quranPct = totalQuranAyahs > 0 ? Math.round(memorizedAyahs / totalQuranAyahs * 100) : 0;
    const sourahsDone = quranSourahsCompleted(data);
    const sourahsTotal = typeof SURAHS !== "undefined" ? SURAHS.length : 0;
    const hks = harakatStats(data);
    loadParentRecordings(studentId); // se remplit juste après l'affichage du tableau de bord
    setTimeout(() => { renderParentPhoto(studentId, data.photo || ""); addParentTourButton(); }, 0);
    const sc = data.quizScores || [];
    const avgQuiz = sc.length > 0 ? Math.round(sc.reduce((a,s)=>a+(s.score/s.total*100),0)/sc.length) : null;
    const lastActivity = data.lastActivity ? new Date(data.lastActivity).toLocaleDateString("fr-FR") : bi("لا يوجد نشاط بعد","pNoActivity");
    const messages = (data.parentMessages || []).slice().sort((a,b)=>b.date.localeCompare(a.date));
    const anns = (school.announcements || []).filter(a => a.target === "parents").slice().reverse();

    const catInfo = {
        general:     { icon: "📋", label: bi("عام","pCatGeneral"),     color: "#667eea" },
        absence:     { icon: "📅", label: bi("غياب","pCatAbsence"),    color: "#e67e22" },
        conduite:    { icon: "⚠️", label: bi("سلوك","pCatConduct"),    color: "#e74c3c" },
        felicitation:{ icon: "🌟", label: bi("تهنئة","pCatCongrats"),  color: "#27ae60" },
    };

    document.getElementById("parent-dashboard-content").innerHTML = `
        <h2 style="text-align:center;color:var(--primary);margin-bottom:20px">👦 ${studentName}</h2>

        <div class="teacher-summary" style="margin-bottom:20px">
            <div class="summary-card"><div class="s-num">${pct}%</div><div class="s-label">🔤 ${bi("الحروف","pLetters")}</div></div>
            <div class="summary-card"><div class="s-num">${quranPct}%</div><div class="s-label">📖 ${bi("القرآن (الآيات)","pQuran")}</div></div>
            <div class="summary-card"><div class="s-num">${sourahsDone}/${sourahsTotal}</div><div class="s-label">✅ ${bi("سور كاملة","pSourahs")}</div></div>
            <div class="summary-card"><div class="s-num">${avgQuiz !== null ? avgQuiz+"%" : "—"}</div><div class="s-label">🏆 ${bi("الاختبارات","pQuiz")} (${sc.length})</div></div>
            <div class="summary-card"><div class="s-num">${hks.pct}%</div><div class="s-label">🔤 ${bi("الحركات المتقنة","hkMastered")} (${hks.mastered}/${hks.total})</div></div>
        </div>
        ${hks.weak ? `<div class="hk-class-weak" style="margin-bottom:20px">💡 ${bi("للمراجعة","hkWeak")} : <strong>${hkCatLabel(hks.weak)}</strong></div>` : ""}
        ${(() => { const g = data.game; if (!g || !g.xp) return "";
            const lv = gameLevel(g.xp), alive = g.lastGoalDay === todayLocalIso() || g.lastGoalDay === gameYesterday();
            return `<div class="p-game"><span class="p-game-m">${gameMascotAt(lv - 1, g)}</span><div><strong>🎮 ${bi("مغامرة حروفي","pGameTitle")}</strong><br>
                ${bi("المستوى","gLevel")} ${lv} · ${gameTitle(lv)} · ⭐ ${g.xp} · 🔥 ${alive ? g.streak : 0} ${bi("أيام متتالية","pGameStreak")} · 🏅 ${(g.badges || []).length}</div></div>`; })()}
        ${currentOrgType === "family" ? `<div id="parent-photo"></div>` : ""}
        <div class="admin-section" style="margin-bottom:20px">${quranNamesHtml(data)}</div>
        <div id="parent-recordings"></div>

        <div class="admin-section" style="margin-bottom:20px">
            <h3 style="margin-bottom:10px">📅 ${bi("آخر نشاط","pLastActivity")}</h3>
            <p style="color:#555">${lastActivity}</p>
        </div>

        <div class="admin-section" style="margin-bottom:20px">
            <h3 style="margin-bottom:10px">✉️ ${bi("رسائل المدرسة","schoolMessages")}</h3>
            ${messages.length === 0
                ? `<p style="color:#777;text-align:center;padding:20px 0">${bi("لا توجد رسائل حالياً","noMessageYet")}</p>`
                : messages.map(m => {
                    const info = catInfo[m.category] || catInfo.general;
                    return `<div style="border-inline-start:4px solid ${info.color};background:#f9f9fb;border-radius:10px;padding:12px 14px;margin-bottom:10px">
                        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                            <span style="font-weight:700;color:${info.color}">${info.icon} ${info.label}</span>
                            <span style="font-size:12px;color:#666">${new Date(m.date).toLocaleDateString("fr-FR")}</span>
                        </div>
                        <p style="color:#333;margin:0">${m.text}</p>
                        ${m.author ? `<p style="font-size:12px;color:#777;margin-top:6px">— ${m.author}</p>` : ""}
                    </div>`;
                }).join("")
            }
        </div>

        <div class="admin-section" style="margin-bottom:20px">
            <h3 style="margin-bottom:10px">📢 ${bi("إعلانات الإدارة","dirAnnouncements")}</h3>
            ${anns.length === 0
                ? `<p style="color:#777;text-align:center;padding:14px 0">${bi("لا توجد إعلانات حالياً","pNoAnn")}</p>`
                : anns.map(a => `<div style="border-bottom:1px solid #f0f0f0;padding:10px 0">
                        <p style="font-size:12px;color:#888;margin:0 0 4px">${a.authorName || ""} · ${new Date(a.date).toLocaleDateString("fr-FR")}</p>
                        <p style="margin:0;white-space:pre-wrap">${a.text}</p>
                    </div>`).join("")
            }
        </div>

        <div class="admin-section">
            <h3 style="margin-bottom:10px">💬 ${bi("محادثة مع الإدارة","dirDiscussion")}</h3>
            <div id="parent-thread-box" style="max-height:280px;overflow-y:auto;padding:8px 4px;margin-bottom:10px"></div>
            <div style="display:flex;gap:8px">
                <textarea id="parent-thread-input" class="admin-input" rows="2" style="flex:1;resize:none" placeholder="اكتب رسالتك هنا..."></textarea>
                <button onclick="parentSendMsg()" class="btn-admin-add" style="align-self:flex-end">📤</button>
            </div>
        </div>
    `;
    document.getElementById("parent-thread-box").innerHTML = threadHtml(data.thread || [], "parent");
    applyPlaceholderTranslations();
    await updateDoc(doc(db,"eleves",studentId), { annLastSeen: new Date().toISOString(), threadLastSeen: new Date().toISOString() }).catch(()=>{});
}

// Load student names when class code is entered
window.loadStudentNames = async () => {
    const sid=document.getElementById("student-school").value;
    const cid=document.getElementById("student-class").value;
    const code=document.getElementById("student-code").value.trim().toUpperCase();
    const sel=document.getElementById("student-name-select");
    const msg=document.getElementById("student-list-msg");

    sel.style.display="none";
    msg.style.display="none";
    sel.innerHTML='<option value="">-- اختر اسمك --</option>';

    if(!sid||!cid||!code||code.length<5) return;

    msg.style.display="block";
    try {
        const schoolSnap=await getDoc(doc(db,"ecoles",sid));
        const schoolData=schoolSnap.data();
        const classData=schoolData?.classes?.[cid];
        if(!classData||classData.code!==code){msg.style.display="none";return;}
        const students=classData.students||[];
        if(students.length===0){
            msg.textContent="⚠️ Aucun élève dans cette classe — contactez votre directeur";
            return;
        }
        students.sort().forEach(name=>{
            sel.innerHTML+=`<option value="${name}">${name}</option>`;
        });
        msg.style.display="none";
        sel.style.display="block";
        sel.onchange = () => showPinFieldIfNeeded(sid, cid, sel.value);
    } catch(e) {
        msg.style.display="none";
    }
};

// ✅ Le champ PIN reste toujours visible en permanence (élève et parent) — on vide juste
// sa valeur au changement de sélection, sans jamais le masquer.
window.showPinFieldIfNeeded = async (sid, cid, name) => {
    const pinContainer = document.getElementById("pin-container");
    if (!pinContainer) return;
    pinContainer.style.display = "block";
    const pinInput = document.getElementById("student-pin");
    if (pinInput) pinInput.value = "";
};

window.loginTeacher = async () => {
    const email=document.getElementById("teacher-email").value.trim().toLowerCase();
    const pwd=document.getElementById("teacher-pwd").value;
    if(!email||!pwd){showError("Remplissez email et mot de passe");return;}
    const snap=await getDoc(doc(db,"profs",email));
    if(!snap.exists()){showError("Compte introuvable");document.getElementById("teacher-first-login").classList.remove("hidden");return;}
    const data=snap.data();
    if(!data.password){showError("Créez votre mot de passe");document.getElementById("teacher-first-login").classList.remove("hidden");return;}
    if(data.password!==btoa(pwd)){showError("Mot de passe incorrect");return;}
    const teacherSchool=(await getDoc(doc(db,"ecoles",data.schoolId))).data();
    const teacherAccessError = checkSchoolAccessValid(teacherSchool);
    if (teacherAccessError) { showError(teacherAccessError); return; }
    currentUser=email; currentRole="teacher"; currentSchoolId=data.schoolId; currentClassId=data.classId;
    document.getElementById("teacher-header-name").textContent="👩‍🏫 "+data.name;
    currentOrgType = teacherSchool?.orgType || "school";
    // Pas de vie de classe à gérer pour une famille : masquer Appel et Liste de classe
    document.getElementById("t-tab-btn-attendance")?.classList.toggle("hidden", currentOrgType === "family");
    document.getElementById("t-tab-btn-classlist")?.classList.toggle("hidden", currentOrgType === "family");
    applySchoolBranding(teacherSchool);
    applyFeatureTranslations(teacherSchool?.uiLang);
    showScreen("screen-teacher"); await loadTeacherDashboard();
};

window.loginSchoolAdmin = async () => {
    const email=document.getElementById("schooladmin-email").value.trim().toLowerCase();
    const pwd=document.getElementById("schooladmin-pwd").value;
    if(!email||!pwd){showError("Remplissez email et mot de passe");return;}
    const snap=await getDoc(doc(db,"school_admins",email));
    if(!snap.exists()){showError("Compte introuvable");return;}
    const data=snap.data();
    if(data.password!==btoa(pwd)){showError("Mot de passe incorrect");return;}
    const school=(await getDoc(doc(db,"ecoles",data.schoolId))).data();
    const adminAccessError = checkSchoolAccessValid(school);
    if (adminAccessError) { showError(adminAccessError); return; }
    currentUser=email; currentRole="schooladmin"; currentSchoolId=data.schoolId;
    currentOrgType = school.orgType || "school"; // rétrocompatibilité : anciennes écoles sans ce champ = "school"
    document.getElementById("schooladmin-title").textContent=(currentOrgType==="family"?"👨‍👩‍👧 ":"🏫 ")+school.name;
    applySchoolBranding(school);
    applyFeatureTranslations(school?.uiLang);
    showScreen("screen-schooladmin"); await loadSchoolAdminDashboard();
};

window.loginSuperAdmin = async () => {
    const email=(document.getElementById("superadmin-email")?.value||"").trim().toLowerCase();
    const pwd=document.getElementById("superadmin-pwd").value;
    if(!email||!pwd){showError("Entrez l'e-mail et le mot de passe du compte Super Admin");return;}
    try {
        await signInWithEmailAndPassword(auth, email, pwd); // vérifié par Firebase, pas par l'appli
    } catch (e) {
        const c = e?.code || "";
        showError(c.includes("too-many-requests") ? "Trop d'essais : réessayez dans quelques minutes"
                : c.includes("network") ? "Pas de connexion internet"
                : "E-mail ou mot de passe incorrect");
        return;
    }
    currentRole="superadmin";
    try { helpRenderFab(); } catch (e) {} // pastille « nouveautés » réservée au Super Admin
    showScreen("screen-superadmin"); await loadSuperAdminDashboard();
};

window.showFirstLogin = ()=>showScreen("screen-first-login");

window.doFirstLogin = async () => {
    const email=document.getElementById("fl-email").value.trim().toLowerCase();
    const code=document.getElementById("fl-code").value.trim();
    const pwd1=document.getElementById("fl-pwd1").value;
    const pwd2=document.getElementById("fl-pwd2").value;
    const err=document.getElementById("fl-error");
    err.classList.add("hidden");
    if(!email||!code||!pwd1||!pwd2){err.textContent="Tous les champs sont requis";err.classList.remove("hidden");return;}
    if(pwd1!==pwd2){err.textContent="Mots de passe différents";err.classList.remove("hidden");return;}
    if(pwd1.length<6){err.textContent="6 caractères minimum";err.classList.remove("hidden");return;}
    const snap=await getDoc(doc(db,"profs",email));
    if(!snap.exists()){err.textContent="Email non trouvé";err.classList.remove("hidden");return;}
    const data=snap.data();
    if(data.activationCode!==code){err.textContent="Code d'activation incorrect";err.classList.remove("hidden");return;}
    await setDoc(doc(db,"profs",email),{...data,password:btoa(pwd1)});
    alert("✅ Compte activé ! Connectez-vous maintenant.");
    showScreen("screen-login");
};

function showError(msg){
    const el=document.getElementById("login-error");
    el.textContent="❌ "+msg; el.classList.remove("hidden");
    setTimeout(()=>el.classList.add("hidden"),3000);
}

window.logout = ()=>{
    // Super Admin : on ferme sa session Firebase (une session anonyme reprend aussitôt pour les autres)
    try { if (auth.currentUser && !auth.currentUser.isAnonymous) signOut(auth); } catch (e) {}
    // Arrêter toute synthèse vocale en cours
    if(window.speechSynthesis) window.speechSynthesis.cancel();
    demoStopTimer();
    currentUser=null;currentRole=null;currentSchoolId=null;currentClassId=null;selectedRole="student";isDemoMode=false;window._famParentMode=false;famTeachUi(false);
    try { tourStop(); } catch (e) {}
    _game = window._game = null; childWelcomeShown = false; _kidPic = ""; document.getElementById("kid-buddy")?.remove(); try { renderGameBar(); renderDemoNews(); helpRenderFab(); } catch (e) {}
    document.getElementById("header-logo-img")?.classList.remove("child-photo-header");
    applyFeatureTranslations(""); // reset : évite qu'une langue d'école reste affichée pour le prochain utilisateur
    const mainLogo = document.getElementById("login-logo-main");
    if (mainLogo) mainLogo.innerHTML = "🌙"; // revient à l'icône par défaut pour le prochain utilisateur (appareil partagé)
    ["student-code","teacher-email","teacher-pwd","schooladmin-email","schooladmin-pwd","superadmin-email","superadmin-pwd"].forEach(id=>{const el=document.getElementById(id);if(el)el.value="";});
    document.querySelectorAll(".role-btn, .role-card").forEach(b=>b.classList.remove("active"));
    const stuBtn = document.querySelector(".role-btn[data-role='student'], .role-card[data-role='student']");
    if(stuBtn) stuBtn.classList.add("active");
    ["teacher","schooladmin","superadmin"].forEach(r=>document.getElementById("form-"+r).classList.add("hidden"));
    document.getElementById("form-student").classList.remove("hidden");
    // ⚠️ Ne PAS recacher "teacher-first-login" ici : ce lien doit rester visible en permanence
    // sur l'écran de connexion prof (première connexion OU mot de passe oublié), pas seulement
    // après une tentative de connexion échouée.
    const sel=document.getElementById("student-name-select"); if(sel){sel.style.display="none"; sel.innerHTML='<option value="">-- اختر اسمك --</option>';}
    // ✅ Vider tous les écrans pour éviter que les données du compte précédent restent affichées
    ["teacher-exercises-list","teacher-students-list","submissions-list",
     "school-admin-content","superadmin-content","student-exercises-list",
     "ex-target-container"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = "";
    });
    showScreen("screen-login");
    try { helpClose(); fqClose(); wlInit(); } catch (e) {}
};

// MENU ÉLÈVE
// ====== FONCTIONNALITÉS À LA CARTE ======
// Système générique pour activer des options spécifiques à une école/famille (personnalisation
// payante), SANS dupliquer le code : un seul champ `features` par école dans Firestore, lu ici.
// Pour ajouter une nouvelle fonctionnalité à la carte plus tard : ajouter une clé dans `features`
// (via l'écran super-admin) et un `if (await hasFeature("maCle")) { ... }` à l'endroit concerné.
async function hasFeature(key) {
    if (isDemoMode) return true; // la démo montre toutes les options premium
    if (!currentSchoolId) return false;
    const school = (await getDoc(doc(db, "ecoles", currentSchoolId))).data();
    return !!(school?.features && school.features[key]);
}
async function getFeatureValue(key) {
    if (isDemoMode) return key === "customWelcomeMessage" ? "مرحبًا بكم في مدرسة الإحسان 🌙 Bienvenue à l'école Al Ihssane (démo)" : null;
    if (!currentSchoolId) return null;
    const school = (await getDoc(doc(db, "ecoles", currentSchoolId))).data();
    return school?.features?.[key] ?? null;
}

async function buildMenu(){
    if(!currentUser || !currentSchoolId) return;
    const grid=document.getElementById("lettersGrid");
    grid.innerHTML="<div style='text-align:center;padding:40px;color:#777'>⏳</div>";
    const data=await getStudentData(currentUser); grid.innerHTML="";
    lettres.forEach((item,i)=>{const div=document.createElement("div");div.className="circle";div.textContent=item.l;if(data.learned.includes(i))div.classList.add("learned");div.onclick=()=>openLetter(i);grid.appendChild(div);});
    initGame(data);
    applyChildPhoto(data);
    tourAutoStart();
    if(currentRole==="student" && !isDemoMode) await checkExerciseBadge();

    // Première fonctionnalité à la carte : message de bienvenue personnalisé (activé par école/famille)
    const banner = document.getElementById("custom-welcome-banner");
    if (banner) {
        const msg = await getFeatureValue("customWelcomeMessage");
        if (msg) { banner.textContent = msg; banner.classList.remove("hidden"); }
        else banner.classList.add("hidden");
    }
}
async function updateProgress(){
    if(!currentUser) return;
    const data=await getStudentData(currentUser);
    const pct=data.learned.length/lettres.length*100;
    document.getElementById("progress-bar").style.width=pct+"%";
    document.getElementById("compteur").textContent = currentUILang && DYNAMIC_I18N.lettresApprises[currentUILang]
        ? `${data.learned.length} / ${lettres.length} حرف تعلّمته  —  ${data.learned.length} / ${lettres.length} ${DYNAMIC_I18N.lettresApprises[currentUILang]}`
        : data.learned.length+" / "+lettres.length+" حرف تعلّمته";
    if(pct===100) setTimeout(showBravoBadge,500);
    // 🔤 Deuxième ligne : maîtrise des harakat
    let hkLine = document.getElementById("compteur-harakat");
    if (!hkLine) { hkLine = document.createElement("p"); hkLine.id = "compteur-harakat"; hkLine.className = "compteur compteur-harakat";
                   document.getElementById("compteur").after(hkLine); }
    const hs = harakatStats(data);
    hkLine.innerHTML = `<span class="hk-mini-bar"><span style="width:${hs.pct}%"></span></span> 🔤 ${hs.mastered} / ${hs.total} — ${bi("الحركات المتقنة", "hkMastered")}`;
}
window.showMenu=async()=>{showScreen("screen-menu");await buildMenu();await updateProgress();};
window.switchTab=(name,btn)=>{
    document.querySelectorAll(".tab-btn").forEach(b=>b.classList.remove("active"));btn.classList.add("active");
    document.querySelectorAll(".tab-content").forEach(t=>t.classList.add("hidden"));
    document.getElementById("tab-"+name).classList.remove("hidden");
    if(name==="trace")initTrace();
};

// LETTRE
async function openLetter(i){gameMark("letter");letterIndex=i;isFlipped=false;document.getElementById("letter-card-inner").classList.remove("flipped");showScreen("screen-letter");loadLetter();await buildDots();}
window.recordCurrentLetter = () => {
    const l = lettres[letterIndex].l;
    openRecordingWidget('letter', l, l, l);
};
function loadLetter(){
    const item=lettres[letterIndex];
    document.getElementById("lettre").textContent=item.l;
    document.getElementById("mot").textContent=item.mot;
    document.getElementById("image").src=item.img;
    document.getElementById("audio").src=item.son;
    const fe=document.getElementById("letter-forms");fe.innerHTML="";
    item.formes.forEach(f=>{const b=document.createElement("span");b.className="letter-form-badge";b.textContent=f;fe.appendChild(b);});
    isFlipped=false;document.getElementById("letter-card-inner").classList.remove("flipped");
    setTimeout(()=>document.getElementById("audio").play().catch(()=>{}),300+(window._sayDelay||0));window._sayDelay=0;buildDots();
}
async function buildDots(){
    const el=document.getElementById("letter-dots");el.innerHTML="";
    const data=await getStudentData(currentUser);
    const start=Math.max(0,Math.min(letterIndex-3,lettres.length-7));
    for(let i=start;i<Math.min(start+7,lettres.length);i++){const d=document.createElement("div");d.className="letter-dot";if(data.learned.includes(i))d.classList.add("done");if(i===letterIndex)d.classList.add("active");el.appendChild(d);}
}
window.flipCard=()=>{isFlipped=!isFlipped;document.getElementById("letter-card-inner").classList.toggle("flipped",isFlipped);};
window.nextLetter=()=>{letterIndex=(letterIndex+1)%lettres.length;loadLetter();};
window.prevLetter=()=>{letterIndex=(letterIndex-1+lettres.length)%lettres.length;loadLetter();};
window.playSound=()=>{const a=document.getElementById("audio");a.currentTime=0;a.play().catch(()=>{});gameEvent("listen");};
// ===== ENCOURAGEMENT : mot court, gradué, dans la 2e langue de l'école =====
// Plutôt qu'une longue phrase arabe tirée au hasard, un seul mot simple est prononcé et affiché,
// de plus en plus fort à mesure que l'élève progresse (Bien → Bravo → Excellent), dans la langue
// seconde configurée pour l'école (currentUILang). Sans 2e langue configurée, reste en arabe seul.
const ENCOURAGEMENT_WORDS = {
    fr: ["Bien !", "Bravo !", "Excellent !"],
    nl: ["Goed!", "Bravo!", "Uitstekend!"],
    en: ["Good!", "Bravo!", "Excellent!"],
    es: ["¡Bien!", "¡Bravo!", "¡Excelente!"],
    "":  ["أحسنت!", "رائع!", "ممتاز!"],
};
const TTS_LANG_CODES = { fr: "fr-FR", nl: "nl-NL", en: "en-US", es: "es-ES" };

function encouragementWordForLevel(level) {
    const words = ENCOURAGEMENT_WORDS[currentUILang] || ENCOURAGEMENT_WORDS[""];
    const tier = Math.min(level - 1, words.length - 1);
    return words[Math.max(tier, 0)];
}

function speakEncouragementWord(word) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(word.replace(/[!¡]/g, ""));
    utt.lang = TTS_LANG_CODES[currentUILang] || "ar-SA";
    utt.rate = 0.9;
    window.speechSynthesis.speak(utt);
}

function injectEncouragementStarStyles() {
    if (document.getElementById("enc-star-styles")) return;
    const style = document.createElement("style");
    style.id = "enc-star-styles";
    style.textContent = `
        .enc-star-layer { position: fixed; inset: 0; z-index: 9998; pointer-events: none; display: flex; align-items: center; justify-content: center; }
        .enc-star-pop { position: absolute; display: flex; flex-direction: column; align-items: center; opacity: 0; transform: scale(0.3); animation: encStarPop 0.9s cubic-bezier(.34,1.56,.64,1) forwards; }
        .enc-star-pop .enc-star-icon { font-size: 70px; line-height: 1; filter: drop-shadow(0 4px 10px rgba(0,0,0,0.25)); }
        .enc-star-pop .enc-star-word { font-size: 22px; font-weight: 900; color: #fff; background: linear-gradient(135deg,#f7b733,#fc4a1a); padding: 4px 16px; border-radius: 20px; margin-top: -10px; box-shadow: 0 4px 12px rgba(0,0,0,0.2); white-space: nowrap; }
        @keyframes encStarPop {
            0%   { opacity: 0; transform: scale(0.2) rotate(-15deg); }
            50%  { opacity: 1; transform: scale(1.15) rotate(5deg); }
            70%  { transform: scale(1) rotate(0deg); }
            100% { opacity: 0; transform: scale(0.9) translateY(-40px); }
        }
    `;
    document.head.appendChild(style);
}

// Le mot "jaillit" 3 fois dans une étoile, en léger décalage, pour marquer le coup sans être long
function launchEncouragementStars(word) {
    injectEncouragementStarStyles();
    const layer = document.createElement("div");
    layer.className = "enc-star-layer";
    document.body.appendChild(layer);
    for (let i = 0; i < 3; i++) {
        setTimeout(() => {
            const pop = document.createElement("div");
            pop.className = "enc-star-pop";
            pop.innerHTML = `<div class="enc-star-icon">⭐</div><div class="enc-star-word">${word}</div>`;
            layer.appendChild(pop);
            setTimeout(() => pop.remove(), 900);
        }, i * 380);
    }
    setTimeout(() => layer.remove(), 3 * 380 + 900);
}

// ===== ANIMATION DE CÉLÉBRATION PAR NIVEAU =====
// Niveau 1 (5 lettres) → 5 éléments, niveau 2 (10 lettres) → 10 éléments, etc.
// Alterne entre deux styles : "montée" façon ballons, et "explosion" façon feu d'artifice.
const LEVEL_ANIM_EMOJIS = ["🎈", "❤️", "⭐", "🎉", "🌟", "🏆", "🎊", "💫", "🌈", "🔥"];

function injectLevelAnimStyles() {
    if (document.getElementById("level-anim-styles")) return;
    const style = document.createElement("style");
    style.id = "level-anim-styles";
    style.textContent = `
        @keyframes levelAnimRise {
            0%   { transform: translate(0, 0) rotate(0deg); opacity: 1; }
            80%  { opacity: 1; }
            100% { transform: translate(var(--drift), -110vh) rotate(var(--spin)); opacity: 0; }
        }
        @keyframes levelAnimBurst {
            0%   { transform: translate(0, 0) scale(0.5); opacity: 1; }
            70%  { opacity: 1; }
            100% { transform: translate(var(--dx), var(--dy)) scale(1); opacity: 0; }
        }
        .level-anim-item { position: fixed; z-index: 9998; pointer-events: none; will-change: transform, opacity; }
    `;
    document.head.appendChild(style);
}

// level = 1, 2, 3... (calculé à partir du nombre de lettres apprises ÷ 5)
function launchLevelAnimation(level) {
    injectLevelAnimStyles();
    const emoji = LEVEL_ANIM_EMOJIS[(level - 1) % LEVEL_ANIM_EMOJIS.length];
    const count = Math.min(level * 5, 40); // plafond pour rester fluide aux niveaux avancés
    const isRiseStyle = level % 2 === 1; // niveaux impairs = "ballons" montants, pairs = "feu d'artifice"

    for (let i = 0; i < count; i++) {
        const el = document.createElement("div");
        el.className = "level-anim-item";
        el.textContent = emoji;
        el.style.fontSize = (40 + Math.random() * 28) + "px";

        if (isRiseStyle) {
            // 🎈 Style "ballons" : montée depuis le bas de l'écran, avec une légère dérive
            const startX = Math.random() * 100;
            const drift = (Math.random() * 160 - 80) + "px";
            const duration = 3 + Math.random() * 2;
            const spin = (Math.random() * 60 - 30) + "deg";
            el.style.left = startX + "vw";
            el.style.bottom = "-40px";
            el.style.setProperty("--drift", drift);
            el.style.setProperty("--spin", spin);
            el.style.animation = `levelAnimRise ${duration}s ease-in ${Math.random() * 0.6}s forwards`;
        } else {
            // 🎆 Style "feu d'artifice" : explosion depuis un point aléatoire vers l'extérieur
            const originX = 20 + Math.random() * 60; // vw
            const originY = 20 + Math.random() * 40; // vh
            const angle = Math.random() * Math.PI * 2;
            const distance = 80 + Math.random() * 140;
            const dx = Math.cos(angle) * distance + "px";
            const dy = Math.sin(angle) * distance + 60 + "px"; // + gravité légère
            const duration = 1 + Math.random() * 0.8;
            el.style.left = originX + "vw";
            el.style.top = originY + "vh";
            el.style.setProperty("--dx", dx);
            el.style.setProperty("--dy", dy);
            el.style.animation = `levelAnimBurst ${duration}s ease-out ${Math.random() * 0.5}s forwards`;
        }

        document.body.appendChild(el);
        setTimeout(() => el.remove(), 6000);
    }
}

window.markLearned=async()=>{
    const data=await getStudentData(currentUser);
    if(!data.learned.includes(letterIndex)){
        data.learned.push(letterIndex);data.lastActivity=new Date().toISOString();data.schoolId=currentSchoolId;data.classId=currentClassId;
        await saveStudentData(currentUser,data);
        gameEvent("letter",{n:data.learned.length});
        // 🎉 Encouragement gradué + animation tous les 5 lettres apprises
        if (data.learned.length % 5 === 0) {
            const level = data.learned.length / 5;
            const word = encouragementWordForLevel(level);
            launchEncouragementStars(word);
            launchLevelAnimation(level);
            speakEncouragementWord(word);
        }
    }
    await window.showMenu();
};

// QUIZ
// 🔀 Barre de modes : l'élève passe d'un exercice à l'autre sans revenir à l'écran de départ
let quizSession = 0; // change à chaque nouvelle partie : les minuteries d'une ancienne partie s'ignorent
const QUIZ_MODES = [
    { m:"image",   e:"🖼️", ar:"الصورة",  tr:{ fr:"Image",   nl:"Afbeelding", en:"Picture",  es:"Imagen" } },
    { m:"letter",  e:"🔤", ar:"الحرف",   tr:{ fr:"Lettre",  nl:"Letter",     en:"Letter",   es:"Letra" } },
    { m:"word",    e:"📝", ar:"الكلمة",  tr:{ fr:"Mot",     nl:"Woord",      en:"Word",     es:"Palabra" } },
    { m:"harakat", e:"🔊", ar:"المقطع",  tr:{ fr:"Syllabe", nl:"Lettergreep",en:"Syllable", es:"Sílaba" } },
];
function renderQuizModeBar() {
    const html = QUIZ_MODES.map(x => `<button class="qmb-btn${quizMode === x.m ? " on" : ""}" onclick="quizSwitchMode('${x.m}')">
        <span class="qmb-e">${x.e}</span><span class="qmb-ar">${x.ar}</span>${currentUILang && x.tr[currentUILang] ? `<span class="qmb-tr">${x.tr[currentUILang]}</span>` : ""}</button>`).join("");
    document.querySelectorAll(".quiz-mode-bar").forEach(el => el.innerHTML = html);
    document.querySelectorAll(".qmb-hint").forEach(el => el.textContent = "🔀 " + bi("أو اختر تمرينًا آخر", "quizOther"));
}
window.quizSwitchMode = (m) => {
    try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) {}
    if (m === "harakat") window.startHarakatQuizMenu(); else window.startQuiz(m);
};
window.startQuiz=mode=>{
    quizSession++;
    quizMode=mode;quizCurrent=0;quizCorrect=0;quizWrong=0;
    quizQuestions=[...lettres].sort(()=>Math.random()-0.5).slice(0,10).map(item=>({item,choices:[...lettres.filter(l=>l.l!==item.l).sort(()=>Math.random()-0.5).slice(0,3),item].sort(()=>Math.random()-0.5)}));
    document.getElementById("quiz-intro").classList.add("hidden");document.getElementById("quiz-game").classList.remove("hidden");document.getElementById("quiz-result").classList.add("hidden");renderQuizModeBar();showQuestion();
};
function showQuestion(){
    if(quizCurrent>=quizQuestions.length){showQuizResult();return;}
    const q=quizQuestions[quizCurrent];
    document.getElementById("quiz-q-count").textContent=(quizCurrent+1)+"/10";
    document.getElementById("quiz-correct-count").textContent="✓ "+quizCorrect;
    document.getElementById("quiz-wrong-count").textContent="✗ "+quizWrong;
    const qEl=document.getElementById("quiz-question");qEl.innerHTML="";
    if(quizMode==="image"){const i=document.createElement("img");i.src=q.item.img;i.className="q-img";i.style.cssText="width:min(60vw,260px);height:min(60vw,260px);object-fit:cover;border-radius:18px";qEl.appendChild(i);}
    else if(quizMode==="letter"){const s=document.createElement("span");s.className="q-letter";s.textContent=q.item.l;qEl.appendChild(s);}
    else{const s=document.createElement("span");s.className="q-word";s.textContent=q.item.mot;qEl.appendChild(s);}
    const ce=document.getElementById("quiz-choices");ce.innerHTML="";
    q.choices.forEach(choice=>{const btn=document.createElement("button");btn.className="choice-btn";
        if(quizMode==="image"||quizMode==="word")btn.textContent=choice.l;
        else{btn.innerHTML=`<img src="${choice.img}" class="choice-img" alt="">`;btn.classList.add("choice-pic");}
        btn.onclick=()=>{document.querySelectorAll(".choice-btn").forEach(b=>b.onclick=null);const ok=choice.l===q.item.l;btn.classList.add(ok?"correct":"wrong");if(ok){quizCorrect++;gameEvent("quizRight");}else{quizWrong++;document.querySelectorAll(".choice-btn").forEach(b=>{if((quizMode==="image"||quizMode==="word")&&b.textContent===q.item.l)b.classList.add("correct");});}quizCurrent++;const ss=quizSession;setTimeout(()=>{if(ss===quizSession)showQuestion();},900);};ce.appendChild(btn);});
}
async function showQuizResult(){
    document.getElementById("quiz-game").classList.add("hidden");document.getElementById("quiz-result").classList.remove("hidden");renderQuizModeBar();
    const pct=Math.round(quizCorrect/quizQuestions.length*100);
    document.getElementById("result-emoji").textContent=pct>=80?"🏆":pct>=50?"😊":"💪";
    document.getElementById("result-title").textContent=pct>=80?"ممتاز!":pct>=50?"أحسنت!":"حاول مجدداً!";
    document.getElementById("result-score").textContent=quizCorrect+" / "+quizQuestions.length+" إجابة صحيحة";
    const data=await getStudentData(currentUser);data.quizScores=data.quizScores||[];data.quizScores.push({score:quizCorrect,total:quizQuestions.length,date:new Date().toISOString(),mode:quizMode});if(quizMode==="harakat")hqMergeResults(data);data.lastActivity=new Date().toISOString();await saveStudentData(currentUser,data);gameEvent("quizDone",{score:quizCorrect,total:quizQuestions.length,mode:quizMode,data});await updateProgress();
}
window.resetQuiz=()=>{if(quizMode==="harakat"){quizMode=null;}document.getElementById("quiz-intro").classList.remove("hidden");document.getElementById("quiz-game").classList.add("hidden");document.getElementById("quiz-result").classList.add("hidden");};

// TRACÉ
function initTrace(){
    const picker=document.getElementById("trace-picker");picker.innerHTML="";
    lettres.forEach((item,i)=>{const btn=document.createElement("button");btn.className="trace-pick-btn"+(i===traceSelectedLetter?" active":"");btn.textContent=item.l;btn.onclick=()=>{traceSelectedLetter=i;document.querySelectorAll(".trace-pick-btn").forEach(b=>b.classList.remove("active"));btn.classList.add("active");clearCanvas();drawNotebookBg();};picker.appendChild(btn);});
    // Use enhanced canvas setup
    setupEnhancedCanvas("trace-canvas");
    drawNotebookBg();

    // 🖊️ Remplir le sélecteur de lettre pour l'écriture automatique
    const awSelect = document.getElementById("autowrite-letter-select");
    if (awSelect && awSelect.options.length === 0) {
        lettres.forEach(item => {
            const opt = document.createElement("option");
            opt.value = item.l;
            opt.textContent = item.l;
            awSelect.appendChild(opt);
        });
    }
}
window.clearCanvas=()=>{const c=document.getElementById("trace-canvas");c.getContext("2d").clearRect(0,0,c.width,c.height);};
window.saveTrace=()=>{const c=document.getElementById("trace-canvas");const a=document.createElement("a");a.download="trace_"+lettres[traceSelectedLetter].l+".png";a.href=c.toDataURL();a.click();};

// ===== ÉCRITURE AUTOMATIQUE D'UNE FORME DE LETTRE =====
// ⚠️ Il ne s'agit pas d'un véritable tracé du geste calligraphique (ordre exact des traits),
// mais d'une animation de révélation progressive de la forme choisie, de droite à gauche
// (sens de l'écriture arabe), pour donner un repère visuel à l'élève.
// ✏️ Tracés SVG dessinés à la main pour ر / ز / و : ces 3 lettres ne se lient jamais à la lettre
// suivante, donc elles n'ont réellement que 2 formes visuelles (isolée / reliée à la lettre d'avant),
// répétées dans les 4 cases du menu. On dessine nous-mêmes leur courbe (sommet bas, crochet penché),
// plutôt que de dépendre du rendu d'une police externe.
// Coordonnées dans le repère du SVG (viewBox 0 0 220 220). Le trait est révélé de droite à gauche.
// Courbes volontairement SIMPLES (2 segments quadratiques max) pour rester prévisible :
// moins de points de contrôle = moins de risque qu'une boucle se referme mal (comme le و
// en spirale au dernier essai). Le crochet reste bas (sommet vers y=78, jamais près de y=0),
// et se referme en pointant vers la droite (inclinaison naturelle).
// Le point d'attache (haut de la lettre, ~75,78) reste fixe : c'est de LÀ que "pivote" l'inclinaison,
// donc le trait de connexion horizontal touche toujours le bon endroit, et seul le BAS de la lettre
// penche vers la gauche (pas le haut).
const CUSTOM_LETTER_STROKES = {
    "ر": {
        isolated: "M75,78 Q88,105 66,144 Q51,170 25,165",
        attached: "M188,78 L75,78 Q88,105 66,144 Q51,170 25,165"
    },
    "ز": {
        isolated: "M75,78 Q88,105 66,144 Q51,170 25,165",
        attached: "M188,78 L75,78 Q88,105 66,144 Q51,170 25,165",
        dot: { cx: 78, cy: 50, r: 7 }
    },
    "و": {
        // Tête = vrai cercle (aucun risque de mauvais raccord) + queue en crochet séparée,
        // attachée au bas-DROIT du cercle (pas le bas centré), inclinaison renforcée vers la gauche
        circle: { cx: 90, cy: 95, r: 26 },
        tail: "M108,113 Q118,148 88,190 Q65,215 20,205",
        attachedEntry: "M188,113 L108,113" // relie au bas-droit du cercle, à l'horizontale
    }
};

window.playAutoWrite = async () => {
    const letterChar = document.getElementById("autowrite-letter-select").value;
    const formIdx = parseInt(document.getElementById("autowrite-form-select").value, 10);
    const svg = document.getElementById("autowrite-svg");
    const rect_ = () => document.getElementById("revealRect");
    const btn = document.getElementById("btn-autowrite-play");

    const custom = CUSTOM_LETTER_STROKES[letterChar];
    if (custom) {
        // ر ز و ne se lient JAMAIS à la lettre suivante, donc "début" et "fin isolée" (0 et 3)
        // sont identiques : sans trait de liaison. "Milieu" et "fin connectée" (1 et 2) sont
        // aussi identiques entre elles : avec le trait de liaison (reliées à la lettre PRÉCÉDENTE).
        const attached = formIdx === 1 || formIdx === 2;
        const strokeAttrs = `fill="none" stroke="#3D348B" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" clip-path="url(#revealClip)"`;
        let shapeHtml;
        if (custom.circle) {
            // Cas du waw : un vrai <circle> pour la tête (jamais déformé) + la queue en <path> séparé
            const entryHtml = attached ? `<path d="${custom.attachedEntry}" ${strokeAttrs}></path>` : "";
            shapeHtml = `
                ${entryHtml}
                <circle cx="${custom.circle.cx}" cy="${custom.circle.cy}" r="${custom.circle.r}" ${strokeAttrs}></circle>
                <path d="${custom.tail}" ${strokeAttrs}></path>
            `;
        } else {
            const d = custom[attached ? "attached" : "isolated"];
            const dotHtml = custom.dot ? `<circle cx="${custom.dot.cx}" cy="${custom.dot.cy}" r="${custom.dot.r}" fill="#3D348B" clip-path="url(#revealClip)"></circle>` : "";
            shapeHtml = `<path d="${d}" ${strokeAttrs}></path>${dotHtml}`;
        }
        svg.innerHTML = `
            <defs><clipPath id="revealClip"><rect id="revealRect" x="220" y="0" width="0" height="220"></rect></clipPath></defs>
            ${shapeHtml}
        `;
    } else {
        const data = formesMots[letterChar];
        if (!data) {
            svg.innerHTML = `<text x="110" y="120" font-size="16" text-anchor="middle" fill="#888">⚠️ ${letterChar} ?</text>`;
            console.warn("Écriture automatique : aucune forme pour", letterChar);
            return;
        }
        // 🔤 On retire les harakats (تشكيل) pour ne montrer QUE la forme de la lettre
        const formText = data.formes[formIdx].replace(/[\u064B-\u065F\u0670]/g, "");
        svg.innerHTML = `
            <defs><clipPath id="revealClip"><rect id="revealRect" x="220" y="0" width="0" height="220"></rect></clipPath></defs>
            <text x="110" y="150" font-size="110" text-anchor="middle" fill="#3D348B" font-family="'Noto Naskh Arabic', 'Tajawal', Arial" clip-path="url(#revealClip)">${formText}</text>
        `;
    }

    const rect = rect_();
    if (btn) btn.disabled = true;

    const duration = 1800; // ms
    const start = performance.now();
    function step(now) {
        const t = Math.min((now - start) / duration, 1);
        const w = t * 220;
        rect.setAttribute("width", w);
        rect.setAttribute("x", 220 - w); // révélation de droite à gauche
        if (t < 1) requestAnimationFrame(step);
        else if (btn) btn.disabled = false;
    }
    requestAnimationFrame(step);
};

// TABLEAU PROF
async function loadTeacherDashboard(){
    updateTeacherCommsBadge();
    const all=await getAllStudents();
    const mine=Object.entries(all).filter(([id,d])=>{ const byF=d.schoolId===currentSchoolId&&d.classId===currentClassId; const byId=id.includes(currentSchoolId)&&id.includes(currentClassId); return byF||byId; });
    const avg=mine.length>0?Math.round(mine.reduce((a,[,d])=>a+(d.learned.length/lettres.length*100),0)/mine.length):0;
    const finished=mine.filter(([,d])=>d.learned.length===lettres.length).length;
    const totalQuiz=mine.reduce((a,[,d])=>a+(d.quizScores?.length||0),0);
    const hkAvg=mine.length>0?Math.round(mine.reduce((a,[,d])=>a+harakatStats(d).pct,0)/mine.length):0;

    document.getElementById("teacher-summary").innerHTML=`
        <div class="summary-card"><div class="s-num">${mine.length}</div><div class="s-label">${bi("الطلاب","statStudents")}</div></div>
        <div class="summary-card"><div class="s-num">${avg}%</div><div class="s-label">${bi("التقدم المتوسط","statAvgProgress")}</div></div>
        <div class="summary-card"><div class="s-num">${finished}</div><div class="s-label">${bi("المكتملون","statFinished")}</div></div>
        <div class="summary-card"><div class="s-num">${totalQuiz}</div><div class="s-label">${bi("اختبارات","statQuiz")}</div></div>
        <div class="summary-card"><div class="s-num">${hkAvg}%</div><div class="s-label">🔤 ${bi("الحركات","statHarakat")}</div></div>`;
    const classWeak = (() => { const t={}; mine.forEach(([,d])=>{const w=harakatStats(d).weak; if(w) t[w]=(t[w]||0)+1;}); const top=Object.entries(t).sort((a,b)=>b[1]-a[1])[0]; return top?top:null; })();
    const weakBox = document.getElementById("teacher-harakat-weak") || (() => { const d=document.createElement("div"); d.id="teacher-harakat-weak"; document.getElementById("teacher-summary").after(d); return d; })();
    weakBox.innerHTML = classWeak ? `<div class="hk-class-weak">⚠️ ${bi("الحركات","statHarakat")} — ${bi("للمراجعة","hkWeak")} : <strong>${hkCatLabel(classWeak[0])}</strong> (${classWeak[1]} 👤)</div>` : "";

    document.getElementById("teacher-tbody").innerHTML=mine.length===0
        ?`<tr><td colspan="7" style="color:#777;padding:20px">${bi("لا يوجد تلاميذ","noStudentYet")}</td></tr>`
        :mine.map(([id,data])=>{
            let name=id;
            if(data.schoolId&&data.classId){const prefix=data.schoolId+"_"+data.classId+"_";if(id.startsWith(prefix))name=id.slice(prefix.length);else name=id.split("_").slice(4).join(" ")||id.split("_").slice(2).join(" ");}else{name=id.split("_").slice(2).join(" ");}const pct=Math.round(data.learned.length/lettres.length*100);const sc=data.quizScores||[];const avgS=sc.length>0?Math.round(sc.reduce((a,s)=>a+(s.score/s.total*100),0)/sc.length):"-";const date=data.lastActivity?new Date(data.lastActivity).toLocaleDateString("fr-FR"):"Jamais";
            const hasPin = data.pin ? "🔐" : "🔓";
            const pinBtn = `<button class="btn-pin-student" onclick="setPinForStudent('${id}', '${name}')" title="Code personnel">${hasPin}</button>`;
            const msgBtn = window._famParentMode ? "" : `<button class="btn-pin-student" onclick="openMessageModal('${id}', '${name}')" title="Envoyer un message au parent">✉️</button>`;
            return `<tr><td><strong>${name}</strong>${levelPillHtml(id, data)}${gameSummaryHtml(data)}</td><td><div class="progress-mini"><div class="progress-mini-bar"><div class="progress-mini-fill" style="width:${pct}%"></div></div><span>${pct}%</span></div></td><td>${avgS}${avgS!=="-"?"%":""} (${sc.length})</td><td>${harakatCellHtml(data)}</td><td><button class="qn-open" onclick="showQuranNames('${id}', '${name.replace(/'/g, "\\'")}')">📖 ${quranSourahsCompleted(data)} ✅</button></td><td>${date}</td><td style="display:flex;gap:6px">${pinBtn}${msgBtn}<button class="btn-reset-student" onclick="resetOneStudent('${id}')" title="${bi("إعادة تقدّم التلميذ إلى الصفر", "resetStuTip")}">🔄</button></td></tr>`;}).join("");

    // Draw charts
    setTimeout(() => {
        drawStudentsBarChart(mine);
        drawClassDonutChart(mine, avg);
        drawLettersHardChart(mine, "chart-letters-teacher");
    }, 100);
}
function buildHeatmap(students,gridId){
    const fail=new Array(lettres.length).fill(0);
    students.forEach(([,d])=>lettres.forEach((_,i)=>{if(!d.learned.includes(i))fail[i]++;}));
    const max=Math.max(...fail,1);
    document.getElementById(gridId).innerHTML=lettres.map((item,i)=>{const h=fail[i]/max;const r=Math.round(255*h),g=Math.round(255*(1-h*0.7));return `<div class="heat-cell" style="background:rgba(${r},${g},80,0.2);border:2px solid rgba(${r},${g},80,0.5)"><span>${item.l}</span><span class="heat-label">${fail[i]}</span></div>`;}).join("");
}
// 🔄 Remise à zéro d'un élève : efface sa progression (lettres, voyelles, quiz, Coran, étoiles, badges, mots),
// mais garde son niveau (1 ou 2) et sa photo. Son compte et son code de connexion ne changent pas.
window.resetOneStudent=async id=>{
    if(!confirm(bi("إعادة تقدّم هذا التلميذ إلى الصفر؟ ستُمحى الحروف والحركات والاختبارات والقرآن والنجوم والأوسمة. يبقى مستواه وصورته.", "resetStuAsk")))return;
    let keep = {};
    try { const d = await getStudentData(id); ["niveau", "photo", "avatar"].forEach(k => { if (d && d[k] !== undefined) keep[k] = d[k]; }); } catch (e) {}
    await delStudent(id);
    if (Object.keys(keep).length) { try { await setDoc(doc(db, "eleves", id), keep, { merge: true }); } catch (e) {} }
    await loadTeacherDashboard();
};

// ===================================================================
// 🎙️ ENREGISTREMENT VOCAL DE L'ÉLÈVE (Coran, Vocabulaire, Lettres)
// L'élève peut lire un texte, s'enregistrer, se réécouter,
// et envoyer son enregistrement au professeur pour correction.
// ===================================================================
let mediaRecorder = null;
let recordedChunks = [];
let recordedBlob = null;
let recordingTimerInterval = null;
let recordingStartTime = null;
// 24 kbps suffit largement pour de la voix (pas de musique) et permet des enregistrements
// bien plus longs pour le même poids de fichier que le débit par défaut du navigateur.
const RECORDING_BITRATE = 24000;
// Marge de sécurité sous les ~233s théoriques (700 Ko / 3 Ko par seconde à 24 kbps)
const MAX_RECORDING_SECONDS = 180;
let recordingContext = null; // { type: "quran"|"vocab"|"letter", itemId, itemLabel, refText }

window.openRecordingWidget = (type, itemId, itemLabel, refText) => {
    recordingContext = { type, itemId, itemLabel, refText };
    recordedBlob = null;
    document.getElementById("rec-item-label").textContent = itemLabel;
    document.getElementById("rec-item-text").textContent = refText || "";
    document.getElementById("rec-status").textContent = "";
    document.getElementById("rec-timer").classList.add("hidden");
    document.getElementById("rec-playback").classList.add("hidden");
    document.getElementById("rec-send-btn").classList.add("hidden");
    document.getElementById("rec-send-btn").disabled = false;
    document.getElementById("rec-start-btn").classList.remove("hidden");
    document.getElementById("rec-stop-btn").classList.add("hidden");
    document.getElementById("modal-recording").classList.remove("hidden");
};

window.closeRecordingWidget = () => {
    if (mediaRecorder && mediaRecorder.state === "recording") mediaRecorder.stop();
    if (recordingTimerInterval) { clearInterval(recordingTimerInterval); recordingTimerInterval = null; }
    document.getElementById("modal-recording").classList.add("hidden");
};

function formatRecTime(sec) {
    const m = Math.floor(sec / 60), s = sec % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
}

window.startRecording = async () => {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
                // AGC (réglage automatique du volume) désactivé : c'est lui qui causait
                // la baisse progressive du volume pendant les enregistrements plus longs.
                autoGainControl: false,
                echoCancellation: true,
                noiseSuppression: true
            }
        });
        recordedChunks = [];
        // 🔊 Micro amplifié + compresseur : la voix de l'enfant est enregistrée plus fort, sans saturer
        let recStream = stream;
        try {
            const actx = getAudioCtx();
            const src = actx.createMediaStreamSource(stream);
            const pre = actx.createGain(); pre.gain.value = 2.5;
            const comp = actx.createDynamicsCompressor();
            comp.threshold.value = -24; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.25;
            const dest = actx.createMediaStreamDestination();
            src.connect(pre); pre.connect(comp); comp.connect(dest);
            recStream = dest.stream;
        } catch (e) { recStream = stream; }
        // On tente un débit réduit (adapté à la voix) pour permettre des enregistrements plus longs ;
        // si le navigateur ne supporte pas l'option, on retombe sur les réglages par défaut.
        try {
            mediaRecorder = new MediaRecorder(recStream, { audioBitsPerSecond: RECORDING_BITRATE });
        } catch (e) {
            mediaRecorder = new MediaRecorder(recStream);
        }
        mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunks.push(e.data); };
        mediaRecorder.onstop = () => {
            clearInterval(recordingTimerInterval);
            recordingTimerInterval = null;
            document.getElementById("rec-timer").classList.add("hidden");
            recordedBlob = new Blob(recordedChunks, { type: "audio/webm" });
            const audioUrl = URL.createObjectURL(recordedBlob);
            const player = document.getElementById("rec-audio-player");
            player.src = audioUrl;
            document.getElementById("rec-playback").classList.remove("hidden");
            // ⚠️ Chaque document Firestore est limité à 1 Mo : on bloque l'envoi si l'enregistrement
            // est trop long (le stockage se fait directement dans Firestore, sans service payant).
            // Ce cas ne devrait plus arriver grâce au débit réduit + arrêt automatique ci-dessus,
            // mais on garde ce filet de sécurité au cas où le navigateur ignore le débit demandé.
            if (recordedBlob.size > 700 * 1024) {
                document.getElementById("rec-status").textContent = bi("⚠️ التسجيل طويل جدًا، سجّل مقطعًا أقصر", "recTooLong");
                document.getElementById("rec-send-btn").classList.add("hidden");
            } else {
                document.getElementById("rec-send-btn").classList.remove("hidden");
                document.getElementById("rec-status").textContent = bi("✅ تم التسجيل! استمع إليه ثم أرسله", "recDone");
            }
            stream.getTracks().forEach(t => t.stop());
        };
        mediaRecorder.start();
        recordingStartTime = Date.now();
        const timerEl = document.getElementById("rec-timer");
        timerEl.classList.remove("hidden");
        timerEl.textContent = `⏱️ ${formatRecTime(0)} / ${formatRecTime(MAX_RECORDING_SECONDS)}`;
        recordingTimerInterval = setInterval(() => {
            const elapsed = Math.floor((Date.now() - recordingStartTime) / 1000);
            timerEl.textContent = `⏱️ ${formatRecTime(elapsed)} / ${formatRecTime(MAX_RECORDING_SECONDS)}`;
            if (elapsed >= MAX_RECORDING_SECONDS) {
                window.stopRecording();
                document.getElementById("rec-status").textContent = bi("⏹️ تم إيقاف التسجيل تلقائيًا (الحد الأقصى للمدة)", "recAutoStopped");
            }
        }, 500);
        document.getElementById("rec-status").textContent = bi("🔴 جاري التسجيل...", "recInProgress");
        document.getElementById("rec-start-btn").classList.add("hidden");
        document.getElementById("rec-stop-btn").classList.remove("hidden");
    } catch (err) {
        document.getElementById("rec-status").textContent = bi("❌ تعذّر الوصول إلى الميكروفون", "recMicError");
    }
};

window.stopRecording = () => {
    if (mediaRecorder && mediaRecorder.state === "recording") mediaRecorder.stop();
    document.getElementById("rec-stop-btn").classList.add("hidden");
    document.getElementById("rec-start-btn").classList.remove("hidden");
};

window.sendRecordingToTeacher = async () => {
    if (!recordedBlob || !recordingContext) return;
    const btn = document.getElementById("rec-send-btn");
    btn.disabled = true;
    document.getElementById("rec-status").textContent = bi("⏳ جاري الإرسال...", "recSending");
    try {
        // ✅ Pas de Firebase Storage (payant depuis 2026) : on convertit l'audio en base64
        // et on le stocke directement dans Firestore (gratuit).
        // ⚠️ Chaque enregistrement est stocké comme un DOCUMENT SÉPARÉ dans une sous-collection
        // (eleves/{id}/recordings/{recordingId}) plutôt que dans un tableau du document principal.
        // Sinon, la limite de 1 Mo par document Firestore est vite atteinte après 1 ou 2 envois,
        // et tous les envois suivants échouent silencieusement.
        const base64Url = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(recordedBlob);
        });

        await addDoc(collection(db, "eleves", currentUser, "recordings"), {
            date: new Date().toISOString(),
            type: recordingContext.type,
            itemLabel: recordingContext.itemLabel,
            refText: recordingContext.refText || "",
            url: base64Url,
            reviewed: false,
            status: "parent", // 👪 d'abord chez les parents : le professeur ne le voit qu'après leur accord
        });

        document.getElementById("rec-status").textContent = bi("📤 أُرسل إلى والديك! سيستمعان إليه ثم يرسلانه إلى المعلم", "recSent");
        btn.classList.add("hidden");
    } catch (err) {
        document.getElementById("rec-status").textContent = bi("❌ فشل الإرسال، حاول مجددًا", "recSendError");
        btn.disabled = false;
    }
};

// ✅ MESSAGES POUR LES PARENTS
let messageTargetStudentId = null;
window.openMessageModal = (studentId, studentName) => {
    messageTargetStudentId = studentId;
    document.getElementById("msg-student-name").textContent = studentName;
    document.getElementById("msg-category").value = "general";
    document.getElementById("msg-text").value = "";
    document.getElementById("modal-message").classList.remove("hidden");
};
window.closeMessageModal = () => {
    document.getElementById("modal-message").classList.add("hidden");
    messageTargetStudentId = null;
};
window.sendParentMessage = async () => {
    const text = document.getElementById("msg-text").value.trim();
    const category = document.getElementById("msg-category").value;
    if (!text) { alert("Merci d'écrire un message avant d'envoyer."); return; }
    if (!messageTargetStudentId) return;
    const data = await getStudentData(messageTargetStudentId);
    if (!data.parentMessages) data.parentMessages = [];
    data.parentMessages.push({
        date: new Date().toISOString(),
        category,
        text,
        author: window._famParentMode ? "الوليّ / Parent" : currentRole === "teacher" ? "المعلم / Professeur" : "الإدارة / Direction",
    });
    await saveStudentData(messageTargetStudentId, data);
    window.closeMessageModal();
    alert("✅ تم إرسال الرسالة! / Message envoyé !");
};

// ✅ Attribuer/modifier le code ÉLÈVE (différent du code parent, pour un suivi parental fiable)
window.setPinForStudent = async (studentId, studentName) => {
    const data = await getStudentData(studentId);
    const currentPin = data.pin || "";
    const msg = currentPin
        ? `🔐 كود التلميذ ${studentName} الحالي: ${currentPin}
الكود الجديد (اتركه فارغاً للحذف):`
        : `🔓 إنشاء كود التلميذ لـ ${studentName}:`;
    const newPin = prompt(msg, currentPin);
    if (newPin === null) return; // Annulé
    data.pin = newPin.trim() || null;
    if (!data.pin) delete data.pin;
    await saveStudentData(studentId, data);
    await loadTeacherDashboard();
    await refreshStudentsListIfOpen();
    alert(newPin.trim()
        ? `✅ كود التلميذ ${newPin.trim()} — ${studentName}`
        : `🔓 تم حذف كود التلميذ لـ ${studentName}`
    );
};

// ✅ Attribuer/modifier le code PARENT (indépendant du code élève, pour que le parent
// garde son propre accès de suivi, séparé de celui de son enfant)
window.setParentPinForStudent = async (studentId, studentName) => {
    const data = await getStudentData(studentId);
    const currentPin = data.parentPin || "";
    const msg = currentPin
        ? `👪 كود ولي أمر ${studentName} الحالي: ${currentPin}
الكود الجديد (اتركه فارغاً للحذف):`
        : `🔓 إنشاء كود ولي الأمر لـ ${studentName}:`;
    const newPin = prompt(msg, currentPin);
    if (newPin === null) return; // Annulé
    data.parentPin = newPin.trim() || null;
    if (!data.parentPin) delete data.parentPin;
    await saveStudentData(studentId, data);
    await refreshStudentsListIfOpen();
    alert(newPin.trim()
        ? `✅ كود ولي الأمر ${newPin.trim()} — ${studentName}`
        : `🔓 تم حذف كود ولي الأمر لـ ${studentName}`
    );
};

function refreshStudentsListIfOpen() {
    return currentClassForStudents ? loadStudentsList(currentClassForStudents) : Promise.resolve();
}
window.resetAllStudents=async()=>{
    if(!confirm("⚠️ Effacer TOUS les élèves de cette classe ?"))return;
    const all=await getAllStudents();
    for(const[id,d]of Object.entries(all))if(d.schoolId===currentSchoolId&&d.classId===currentClassId)await delStudent(id);
    await loadTeacherDashboard();
};

// ADMIN ÉCOLE
async function loadSchoolAdminDashboard(){
    // 🔒 Fermer tout panneau "élèves de la classe" resté ouvert d'une session précédente
    // (ex: une autre école), pour ne jamais afficher des données d'un autre établissement.
    window.closeStuPanel();
    let school=(await getDoc(doc(db,"ecoles",currentSchoolId))).data();
    currentOrgType = school.orgType || "school";
    // L'onglet Absences n'a pas de sens pour une famille (pas de vie de classe à suivre)
    document.getElementById("sa-tab-btn-absences")?.classList.toggle("hidden", currentOrgType === "family");
    document.getElementById("btn-family-teach")?.classList.toggle("hidden", currentOrgType !== "family");
    window._famParentMode = false;
    familyTourAutoStart();
    await saLoadClasses(school); await saLoadTeachers(school); await saLoadStats();
    const logoInput=document.getElementById("sa-logo-url");
    if(logoInput){ logoInput.value=school?.logoUrl||""; window.saPreviewLogo(); }
    saRenderSoundChoice(school?.revealSound);

    // 🔑 Afficher le code d'école, ou en générer un si l'école n'en a pas encore (créée avant cette mise à jour)
    const codeDisplay = document.getElementById("sa-school-code-display");
    if (codeDisplay) {
        if (!school?.code && !isDemoMode) {
            const existingSchools = await getSchools();
            const existingCodes = new Set(Object.values(existingSchools).map(s => (s.code || "").toUpperCase()));
            let newCode;
            do { newCode = "ECO-" + Math.floor(1000 + Math.random() * 9000); } while (existingCodes.has(newCode));
            await setDoc(doc(db,"ecoles",currentSchoolId), { code: newCode }, { merge: true });
            school = { ...school, code: newCode };
        }
        codeDisplay.textContent = isDemoMode ? "ECO-DEMO" : (school?.code || "—");
        renderSchoolQr(isDemoMode ? "" : school?.code);
    }
    updateDirCommsBadge();
}

// ================================================================
// ===== MODE DÉMO — 100% local, aucune écriture/lecture Firebase =====
// ================================================================
const DEMO_FIRST_NAMES = ["Yassine","Sara","Adam","Lina","Rayan","Nour","Mehdi","Ines","Anas","Salma","Zakaria","Meryem","Ilyas","Hiba","Karim"];
const DEMO_LAST_NAMES  = ["Alami","Benjelloun","Idrissi","Tazi","Fassi","Bennani","Ouazzani","Chraibi","El Amrani","Berrada"];
const DEMO_TEACHER_NAMES = ["Fatima Zahra Idrissi","Youssef El Amrani","Khadija Bennani"];

function generateDemoData(){
    const classDefs = [
        {id:"demo_c1", name:"CP - A", code:"CLS-DEMO1"},
        {id:"demo_c2", name:"CP - B", code:"CLS-DEMO2"},
        {id:"demo_c3", name:"CE1 - A", code:"CLS-DEMO3"},
    ];
    const school = {
        name: "École Al Ihssane (Démo)",
        city: "Bruxelles",
        classes: Object.fromEntries(classDefs.map(c => [c.id, {name:c.name, code:c.code, createdAt:new Date().toISOString()}]))
    };

    const teachers = classDefs.map((c,i) => ({
        email: `demo.prof${i+1}@ecole-demo.be`,
        name: DEMO_TEACHER_NAMES[i],
        classId: c.id,
        password: "demo",
        activationCode: "ACT-DEMO"+(i+1)
    }));

    let nameIdx = 0;
    const students = [];
    classDefs.forEach((c, ci) => {
        const count = 8 + ci*3; // 8, 11, 14 élèves selon la classe
        for (let i=0; i<count; i++){
            const first = DEMO_FIRST_NAMES[nameIdx % DEMO_FIRST_NAMES.length];
            const last  = DEMO_LAST_NAMES[(nameIdx*3) % DEMO_LAST_NAMES.length];
            nameIdx++;
            const id = `demo_school_${c.id}_${first} ${last}`;

            // Progression lettres aléatoire mais cohérente (certains élèves plus avancés)
            const level = Math.random(); // 0 = débutant, 1 = avancé
            const nbLearned = Math.round(level * lettres.length);
            const learned = [...Array(lettres.length).keys()].sort(()=>Math.random()-0.5).slice(0, nbLearned);

            // Progression Coran aléatoire, cohérente avec le niveau de l'élève
            const quranMemorized = {};
            SURAHS.forEach(s => {
                if (Math.random() < level * 0.8) {
                    const nb = Math.round(Math.random() * s.ayahs);
                    quranMemorized[s.id] = [...Array(s.ayahs).keys()].map(n=>n+1).slice(0, nb);
                }
            });

            const quizScores = [];
            const nbQuiz = Math.round(level * 5);
            for (let q=0; q<nbQuiz; q++){
                quizScores.push({score: 5+Math.round(Math.random()*5), total:10, date:new Date(Date.now()-q*86400000).toISOString(), mode:"random"});
            }

            // Harakat : plus l'élève est avancé, plus il maîtrise de syllabes (d'abord a·u·i, puis le reste)
            const hr = {};
            hkAllSyllables().forEach(s => {
                const cat = hkCatOf(s.key);
                const chance = cat === "short" ? level * 1.1 : cat === "sukun" || cat === "madd" ? level * 0.8 - 0.15 : level * 0.6 - 0.25;
                if (Math.random() < Math.max(0, chance)) hr[`${s.i}_${s.key}`] = [1 + Math.round(Math.random() * 2), Math.round(Math.random()), 1];
                else if (Math.random() < level * 0.5) hr[`${s.i}_${s.key}`] = [Math.round(Math.random()), 1 + Math.round(Math.random()), 0];
            });
            for (let q=0; q<Math.round(level*4); q++){
                quizScores.push({score: 4+Math.round(Math.random()*6), total:10, date:new Date(Date.now()-q*86400000-3600000).toISOString(), mode:"harakat"});
            }

            const daysAgo = Math.round(Math.random()*6);
            students.push([id, {
                learned, quranMemorized, quizScores, harakat: { r: hr },
                schoolId: "demo_school", classId: c.id,
                lastActivity: new Date(Date.now()-daysAgo*86400000).toISOString()
            }]);
        }
    });

    return { school, teachers, students };
}

// ===== Dates d'accès (début / expiration) =====
// Une date valide est au format ISO "AAAA-MM-JJ" ET existe vraiment au calendrier (pas de 31/02).
function isIsoDate(str) {
    if (typeof str !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
    const [y, m, d] = str.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
// Date du jour selon l'horloge LOCALE de l'utilisateur (et non l'heure UTC, qui décale d'un jour la nuit)
function todayLocalIso() {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
}
function isoToFr(iso) { return isIsoDate(iso) ? iso.split("-").reverse().join("/") : iso; }
function daysBetweenIso(fromIso, toIso) {
    return Math.round((Date.parse(toIso + "T00:00:00Z") - Date.parse(fromIso + "T00:00:00Z")) / 86400000);
}
// Accepte AAAA-MM-JJ, JJ/MM/AAAA, JJ-MM-AAAA, JJ.MM.AAAA. Vide = "aucune restriction".
// Retourne { ok:true, iso:"AAAA-MM-JJ" | null } ou { ok:false }.
function parseDateInput(text) {
    const t = (text || "").trim();
    if (!t) return { ok: true, iso: null };
    let iso = null, m;
    if ((m = t.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/))) iso = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    else if ((m = t.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/))) iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    return iso && isIsoDate(iso) ? { ok: true, iso } : { ok: false };
}

// Vérifie que l'école/famille est dans sa période d'accès autorisée (accessStart / accessExpiry,
// fixées par le super-admin selon le contrat). Retourne null si tout va bien, sinon un message
// d'erreur bilingue. Une valeur qui n'est pas une vraie date est IGNORÉE (jamais de blocage par erreur).
function checkSchoolAccessValid(school) {
    const today = todayLocalIso();
    if (isIsoDate(school.accessStart) && today < school.accessStart) {
        const d = isoToFr(school.accessStart);
        return `⏳ الوصول لم يبدأ بعد (يبدأ في ${d}) / L'accès n'a pas encore commencé (débute le ${d})`;
    }
    if (isIsoDate(school.accessExpiry) && today > school.accessExpiry) {
        const d = isoToFr(school.accessExpiry);
        return `⌛ انتهت صلاحية الاشتراك (${d}) / L'abonnement a expiré le ${d}. Contactez l'administrateur.`;
    }
    return null;
}

// Badge coloré affiché pour CHAQUE école dans la liste super-admin (même sans date d'expiration)
function subscriptionBadgeHtml(s) {
    const pill = (bg, fg, text) => `<span class="school-city" style="background:${bg};color:${fg};padding:2px 8px;border-radius:8px;font-weight:700">${text}</span>`;
    const today = todayLocalIso();
    const startBad  = s.accessStart  && !isIsoDate(s.accessStart);
    const expiryBad = s.accessExpiry && !isIsoDate(s.accessExpiry);
    if (startBad || expiryBad) return pill("#fdecea", "#c0392b", "⚠️ Date invalide — à corriger (⚙️)");
    if (s.accessStart && today < s.accessStart) return pill("#e8f0fe", "#1a56db", `⏳ Débute le ${isoToFr(s.accessStart)}`);
    if (!s.accessExpiry) return pill("#eef2f3", "#4b6a72", "♾️ Sans expiration");
    const left = daysBetweenIso(today, s.accessExpiry);
    if (left < 0)   return pill("#fdecea", "#c0392b", `⌛ Expiré depuis le ${isoToFr(s.accessExpiry)}`);
    if (left <= 14) return pill("#fff1e0", "#d35400", `⚠️ Expire dans ${left} j (${isoToFr(s.accessExpiry)})`);
    return pill("#e6f6ea", "#1e8449", `✅ Actif jusqu'au ${isoToFr(s.accessExpiry)}`);
}

// 🔒 Le code démo n'est plus écrit en clair dans l'appli : seule son « empreinte » (SHA-256) y figure,
// on ne peut donc plus le lire avec Ctrl+U. Pour changer de code, demandez la nouvelle empreinte.
const DEMO_CODE_HASH = "20945e925573e188e96238b1e85296ce5e920c71763002584a7347e0f580e897";
async function sha256Hex(txt) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}
// ⏱️ L'espace élève de la démo sert à DÉCOUVRIR, pas à travailler : temps limité par jour et par appareil
const DEMO_STUDENT_MINUTES_PER_DAY = 3;
let demoTimer = null;
function demoUsage() {
    try { const u = JSON.parse(localStorage.getItem("hourouf_demo_use") || "{}"); return u.date === todayLocalIso() ? u : { date: todayLocalIso(), ms: 0 }; }
    catch (e) { return { date: todayLocalIso(), ms: 0 }; }
}
function demoSaveUsage(u) { try { localStorage.setItem("hourouf_demo_use", JSON.stringify(u)); } catch (e) {} }
function demoStopTimer() {
    if (demoTimer) { clearInterval(demoTimer); demoTimer = null; }
    document.getElementById("demo-timer")?.remove();
}
function demoLimitText() {
    return `⏱️ انتهى وقت التجربة لهذا اليوم (${DEMO_STUDENT_MINUTES_PER_DAY} دقائق)` +
        `\n\nLe temps d'essai de l'espace élève est terminé pour aujourd'hui (${DEMO_STUDENT_MINUTES_PER_DAY} min).` +
        `\nPour l'utiliser vraiment, il faut un compte école ou famille actif.`;
}
function demoStartTimer() {
    demoStopTimer();
    const pill = document.createElement("div");
    pill.id = "demo-timer"; pill.className = "demo-timer";
    document.body.appendChild(pill);
    let last = Date.now();
    const tick = () => {
        const u = demoUsage(); const now = Date.now(); u.ms += now - last; last = now; demoSaveUsage(u);
        const left = Math.max(0, DEMO_STUDENT_MINUTES_PER_DAY * 60000 - u.ms);
        const m = Math.floor(left / 60000), sec = Math.floor(left % 60000 / 1000);
        pill.textContent = `🎬 تجربة / Démo · ${m}:${String(sec).padStart(2, "0")}`;
        if (left <= 0) { demoStopTimer(); alert(demoLimitText()); window.demoBackToDirector(); }
    };
    tick(); demoTimer = setInterval(tick, 1000);
}

window.startDemoMode = async () => {
    const code = prompt("🔒 Code d'accès démo :");
    if (code === null) return; // annulé
    if ((await sha256Hex(code.trim().toUpperCase())) !== DEMO_CODE_HASH) {
        alert("❌ Code incorrect.");
        return;
    }
    isDemoMode = true;
    currentRole = "schooladmin";
    currentSchoolId = "demo_school";
    currentUser = "demo_admin";
    showScreen("screen-schooladmin");
    document.getElementById("schooladmin-title").textContent = "🎬 École Démo";
    const demo = generateDemoData();
    demo.school.logoUrl = "https://api.dicebear.com/7.x/icons/svg?seed=EcoleDemo&backgroundColor=667eea";
    // Démo : présentée dans la langue choisie sur l'écran d'accueil (français par défaut) ; modifiable ensuite
    demo.school.uiLang = WL_LANGS.includes(wlLang) ? wlLang : "fr";
    applySchoolBranding(demo.school);
    applyFeatureTranslations(demo.school.uiLang);
    window._demoData = demo;
    window._demoStudent = null;
    loadDemoDashboard(demo);
    renderDemoNews();
    setTimeout(() => {
        const logoInput = document.getElementById("sa-logo-url");
        if (logoInput) { logoInput.value = demo.school.logoUrl; window.saPreviewLogo(); }
    }, 50);
    // Ouvrir directement l'onglet Statistiques, le plus parlant pour une démo
    const statsBtn = document.querySelector('.admin-tab[onclick*="sa-stats"]');
    if (statsBtn) switchAdminTab("sa-stats", statsBtn);
};

function loadDemoDashboard({school, teachers, students}){
    const codeDisplay = document.getElementById("sa-school-code-display");
    if (codeDisplay) codeDisplay.textContent = "ECO-DEMO";
    renderSchoolQr("");
    // --- Classes ---
    document.getElementById("sa-classes-list").innerHTML = Object.entries(school.classes).map(([cid,cl]) => {
        const stuCount = students.filter(([,d]) => d.classId===cid).length;
        return `<div class="school-card"><div class="school-card-header"><strong>📚 ${cl.name}</strong><div style="display:flex;align-items:center;gap:8px"><span class="code-badge">🔑 ${cl.code}</span><span class="btn-sm-add" style="background:var(--purple)">👥 ${stuCount} ${bi("تلميذ", "pupilsWord")}</span></div></div><p style="color:#888;font-size:13px;margin:5px 0 0 0">${bi("الرمز الذي يُعطى للتلاميذ", "codeForPupils")} : <strong style="color:#e67e22;font-size:16px">${cl.code}</strong></p></div>`;
    }).join("") + `<p style="color:#777;font-size:13px;padding:10px;text-align:center">🎬 Données fictives à titre d'exemple — la gestion (ajout/suppression) est désactivée en mode démo</p>`;

    // --- Professeurs ---
    document.getElementById("sa-teachers-list").innerHTML =
        `<table class="teacher-table"><thead><tr><th>Nom</th><th>Email</th><th>Classe</th><th>Statut</th><th>Code</th></tr></thead><tbody>`+
        teachers.map(t => {
            const cls = school.classes[t.classId]?.name || "?";
            return `<tr><td>${t.name}</td><td dir="ltr">${t.email}</td><td>${cls}</td><td><span class="badge-active">✅ Actif</span></td><td><code>${t.activationCode}</code></td></tr>`;
        }).join("") + "</tbody></table>";

    // --- Statistiques (résumé + tableau + graphiques) ---
    const avg = students.length>0 ? Math.round(students.reduce((a,[,d])=>a+(d.learned.length/lettres.length*100),0)/students.length) : 0;
    const finished = students.filter(([,d])=>d.learned.length===lettres.length).length;
    const totalQuiz = students.reduce((a,[,d])=>a+(d.quizScores?.length||0),0);
    const quranAvg = students.length>0 ? Math.round(students.reduce((a,[,d])=>a+quranPct(d),0)/students.length) : 0;
    const hkAvg = students.length>0 ? Math.round(students.reduce((a,[,d])=>a+harakatStats(d).pct,0)/students.length) : 0;

    document.getElementById("sa-summary").innerHTML = `
        <div class="summary-card"><div class="s-num">${students.length}</div><div class="s-label">${bi("مجموع الطلاب","statStudentsTotal")}</div></div>
        <div class="summary-card"><div class="s-num">${avg}%</div><div class="s-label">${bi("التقدم المتوسط","statAvgProgress")}</div></div>
        <div class="summary-card"><div class="s-num">${finished}</div><div class="s-label">${bi("المكتملون","statFinished")}</div></div>
        <div class="summary-card"><div class="s-num">${totalQuiz}</div><div class="s-label">${bi("اختبارات","statQuiz")}</div></div>
        <div class="summary-card"><div class="s-num">${quranAvg}%</div><div class="s-label">📖 ${bi("القرآن","statQuranAvg")}</div></div>
        <div class="summary-card"><div class="s-num">${hkAvg}%</div><div class="s-label">🔤 ${bi("الحركات","statHarakat")}</div></div>`;

    document.getElementById("sa-tbody").innerHTML = students.map(([id,data]) => {
        const name = id.split("_").slice(3).join(" ");
        const cls = school.classes[data.classId]?.name || "?";
        const pct = Math.round(data.learned.length/lettres.length*100);
        const sc = data.quizScores||[];
        const avgS = sc.length>0 ? Math.round(sc.reduce((a,s)=>a+(s.score/s.total*100),0)/sc.length) : "-";
        const date = data.lastActivity ? new Date(data.lastActivity).toLocaleDateString("fr-FR") : "Jamais";
        const qPct = quranPct(data);
        const qDone = quranSourahsCompleted(data);
        return `<tr><td>${name}</td><td>${cls}</td><td><div class="progress-mini"><div class="progress-mini-bar"><div class="progress-mini-fill" style="width:${pct}%"></div></div><span>${pct}%</span></div></td><td>${avgS}${avgS!=="-"?"%":""} (${sc.length})</td><td>${date}</td><td><div class="progress-mini"><div class="progress-mini-bar"><div class="progress-mini-fill" style="width:${qPct}%;background:#43e97b"></div></div><span>${qPct}%</span></div><button class="qn-open" onclick="showQuranNames('${id}', '${name.replace(/'/g, "\\'")}')">📖 ${qDone} ✅</button></td><td>${harakatCellHtml(data)}</td><td><button class="btn-pin-student" disabled title="Désactivé en mode démo" style="opacity:0.4">✉️</button></td></tr>`;
    }).join("");

    setTimeout(() => {
        drawClassesBarChart(students, school);
        drawSchoolDonutChart(students, avg, finished);
        drawLettersHardChart(students, "chart-letters-hard");
        drawClassesQuranChart(students, school);
    }, 100);
}


async function saLoadClasses(school){
    const classes=school?.classes?Object.entries(school.classes):[];
    const el=document.getElementById("sa-classes-list");
    el.innerHTML=classes.length===0?`<p style="color:#777;padding:20px">${bi("لا يوجد فصل — أضيفوا واحدًا","noClasses")}</p>`:
    classes.map(([cid,cl])=>{
        const stuCount=cl.students?cl.students.length:0;
        return `<div class="school-card"><div class="school-card-header"><strong>📚 ${cl.name}</strong><div style="display:flex;align-items:center;gap:8px"><span class="code-badge">🔑 ${cl.code||"N/A"}</span><button onclick="openStuPanel('${cid}','${cl.name}')" class="btn-sm-add" style="background:var(--purple)">👥 ${stuCount} ${bi("تلميذ", "pupilsWord")}</button><button onclick="saDeleteClass('${cid}')" class="btn-delete">🗑️</button></div></div><p style="color:#888;font-size:13px;margin:5px 0 0 0">${bi("الرمز الذي يُعطى للتلاميذ", "codeForPupils")} : <strong style="color:#e67e22;font-size:16px">${cl.code||"N/A"}</strong></p></div>`;
    }).join("");
    // Populate teacher class select
    const sel=document.getElementById("sa-teacher-class");
    sel.innerHTML='<option value="">-- Classe --</option>';
    classes.forEach(([cid,cl])=>sel.innerHTML+=`<option value="${cid}">${cl.name}</option>`);
}

window.saAddClass=async()=>{
    if(isDemoMode){alert("🎬 Mode démo : ajout désactivé.\nCette action serait possible avec un vrai compte école.");return;}
    const name=document.getElementById("sa-class-name").value.trim();
    if(!name){alert("Entrez un nom de classe");return;}
    const snap=await getDoc(doc(db,"ecoles",currentSchoolId));const school=snap.data();
    const classCode="CLS-"+Math.random().toString(36).substr(2,5).toUpperCase();
    school.classes=school.classes||{};school.classes["class_"+Date.now()]={name,code:classCode,createdAt:new Date().toISOString()};
    await setDoc(doc(db,"ecoles",currentSchoolId),school);
    document.getElementById("sa-class-name").value="";
    alert("✅ Classe créée !\n\n📚 Classe : " + name + "\n🔑 Code : " + classCode + "\n\nCommuniquez ce code aux élèves !");
    await loadSchoolAdminDashboard();
};

window.saDeleteClass=async cid=>{
    if(isDemoMode){alert("🎬 Mode démo : suppression désactivée.");return;}
    if(!confirm("Supprimer cette classe ?"))return;
    const snap=await getDoc(doc(db,"ecoles",currentSchoolId));const school=snap.data();
    delete school.classes[cid];await setDoc(doc(db,"ecoles",currentSchoolId),school);
    await loadSchoolAdminDashboard();
};

async function saLoadTeachers(school){
    const allTeachers=await getTeachers();
    const myTeachers=Object.entries(allTeachers).filter(([,t])=>t.schoolId===currentSchoolId);
    const classes=school?.classes||{};
    document.getElementById("sa-teachers-list").innerHTML=myTeachers.length===0
        ?`<p style="color:#777;padding:20px">${bi("لا يوجد معلمون","noTeacherYet")}</p>`
        :`<table class="teacher-table"><thead><tr><th>Nom</th><th>Email</th><th>Classe</th><th>Statut</th><th>Code</th><th>⚙️</th></tr></thead><tbody>`+
        myTeachers.map(([email,t])=>{const cls=classes[t.classId]?.name||"?";const status=t.password?`<span class="badge-active">✅ Actif</span>`:`<span class="badge-pending">⏳ En attente</span>`;
            return `<tr><td>${t.name}</td><td dir="ltr">${email}</td><td>${cls}</td><td>${status}</td><td><code>${t.activationCode}</code></td><td><button onclick="saDeleteTeacher('${email}')" class="btn-delete">🗑️</button></td></tr>`;}).join("")+"</tbody></table>";
}

window.saAddTeacher=async()=>{
    if(isDemoMode){alert("🎬 Mode démo : ajout désactivé.\nCette action serait possible avec un vrai compte école.");return;}
    const name=document.getElementById("sa-teacher-name").value.trim();
    const email=document.getElementById("sa-teacher-email").value.trim().toLowerCase();
    const classId=document.getElementById("sa-teacher-class").value;
    if(!name||!email||!classId){alert("Tous les champs sont requis");return;}
    const code="ACT-"+Math.random().toString(36).substr(2,6).toUpperCase();
    await setDoc(doc(db,"profs",email),{name,email,schoolId:currentSchoolId,classId,activationCode:code,createdAt:new Date().toISOString()});
    const res=document.getElementById("sa-teacher-code-result");
    res.innerHTML=`✅ Professeur ajouté !<br>📧 <strong>${email}</strong><br>🔑 Code activation: <strong style="color:var(--primary);font-size:20px">${code}</strong>`;
    res.classList.remove("hidden");
    document.getElementById("sa-teacher-name").value="";document.getElementById("sa-teacher-email").value="";
    await loadSchoolAdminDashboard();
};

window.saDeleteTeacher=async email=>{if(isDemoMode){alert("🎬 Mode démo : suppression désactivée.");return;}if(!confirm("Supprimer ce professeur ?"))return;await deleteDoc(doc(db,"profs",email));await loadSchoolAdminDashboard();};

async function saLoadStats(){
    const all=await getAllStudents();const school=(await getDoc(doc(db,"ecoles",currentSchoolId))).data();
    const mine=Object.entries(all).filter(([,d])=>d.schoolId===currentSchoolId);
    const avg=mine.length>0?Math.round(mine.reduce((a,[,d])=>a+(d.learned.length/lettres.length*100),0)/mine.length):0;
    const finished=mine.filter(([,d])=>d.learned.length===lettres.length).length;
    const totalQuiz=mine.reduce((a,[,d])=>a+(d.quizScores?.length||0),0);
    const quranAvg=mine.length>0?Math.round(mine.reduce((a,[,d])=>a+quranPct(d),0)/mine.length):0;
    const hkAvg=mine.length>0?Math.round(mine.reduce((a,[,d])=>a+harakatStats(d).pct,0)/mine.length):0;

    document.getElementById("sa-summary").innerHTML=`
        <div class="summary-card"><div class="s-num">${mine.length}</div><div class="s-label">${bi("مجموع الطلاب","statStudentsTotal")}</div></div>
        <div class="summary-card"><div class="s-num">${avg}%</div><div class="s-label">${bi("التقدم المتوسط","statAvgProgress")}</div></div>
        <div class="summary-card"><div class="s-num">${finished}</div><div class="s-label">${bi("المكتملون","statFinished")}</div></div>
        <div class="summary-card"><div class="s-num">${totalQuiz}</div><div class="s-label">${bi("اختبارات","statQuiz")}</div></div>
        <div class="summary-card"><div class="s-num">${quranAvg}%</div><div class="s-label">📖 ${bi("القرآن","statQuranAvg")}</div></div>
        <div class="summary-card"><div class="s-num">${hkAvg}%</div><div class="s-label">🔤 ${bi("الحركات","statHarakat")}</div></div>`;

    document.getElementById("sa-tbody").innerHTML=mine.length===0
        ?`<tr><td colspan="8" style="color:#777;padding:20px">${bi("لا يوجد تلاميذ","noStudentYet")}</td></tr>`
        :mine.map(([id,data])=>{
            let name=id;
            if(data.schoolId&&data.classId){const prefix=data.schoolId+"_"+data.classId+"_";if(id.startsWith(prefix))name=id.slice(prefix.length);else name=id.split("_").slice(4).join(" ")||id.split("_").slice(2).join(" ");}else{name=id.split("_").slice(2).join(" ");}const cls=school?.classes?.[data.classId]?.name||"?";const pct=Math.round(data.learned.length/lettres.length*100);const sc=data.quizScores||[];const avgS=sc.length>0?Math.round(sc.reduce((a,s)=>a+(s.score/s.total*100),0)/sc.length):"-";const date=data.lastActivity?new Date(data.lastActivity).toLocaleDateString("fr-FR"):"Jamais";const qPct=quranPct(data);const qDone=quranSourahsCompleted(data);
            return `<tr><td>${name}${levelPillHtml(id, data)}</td><td>${cls}</td><td><div class="progress-mini"><div class="progress-mini-bar"><div class="progress-mini-fill" style="width:${pct}%"></div></div><span>${pct}%</span></div></td><td>${avgS}${avgS!=="-"?"%":""} (${sc.length})</td><td>${date}</td><td><div class="progress-mini"><div class="progress-mini-bar"><div class="progress-mini-fill" style="width:${qPct}%;background:#43e97b"></div></div><span>${qPct}%</span></div><button class="qn-open" onclick="showQuranNames('${id}', '${name.replace(/'/g, "\\'")}')">📖 ${qDone} ✅</button></td><td>${harakatCellHtml(data)}</td><td><button class="btn-pin-student" onclick="openMessageModal('${id}', '${name}')" title="Envoyer un message au parent">✉️</button></td></tr>`;}).join("");

    // Draw charts
    setTimeout(() => {
        drawClassesBarChart(mine, school);
        drawSchoolDonutChart(mine, avg, finished);
        drawLettersHardChart(mine, "chart-letters-hard");
        drawClassesQuranChart(mine, school);
    }, 100);
}

window.switchAdminTab=(name,btn)=>{
    document.querySelectorAll(".admin-tab").forEach(b=>b.classList.remove("active"));btn.classList.add("active");
    document.querySelectorAll(".admin-tab-content").forEach(t=>t.classList.add("hidden"));
    document.getElementById("admin-tab-"+name).classList.remove("hidden");
    if(name==="sa-absences") initDirectorAbsences();
    if(name==="sa-comms") loadDirectorComms();
};

// SUPER ADMIN
async function loadSuperAdminDashboard(){
    await supLoadSchools(); await supLoadStats();
}

async function supLoadSchools(){
    const schools=await getSchools();const el=document.getElementById("sup-schools-list");
    el.innerHTML=Object.keys(schools).length===0?`<p style="color:#777;padding:20px">Aucune école</p>`:
    Object.entries(schools).map(([id,s])=>{
        const classes=s.classes?Object.keys(s.classes).length:0;
        const langBadge = {fr:"🇫🇷",nl:"🇳🇱",en:"🇬🇧",es:"🇪🇸"}[s.uiLang] || "🇸🇦";
        const orgBadge = s.orgType === "family"
            ? `<span class="school-city" style="background:#eee7fb;color:#764ba2;padding:2px 8px;border-radius:8px">👨‍👩‍👧 Famille · ${familyCount(s)}/${familyMax(s)} enfant${familyMax(s)>1?"s":""}</span>`
            : `<span class="school-city" style="background:#e7f3fb;color:#2980b9;padding:2px 8px;border-radius:8px">🏫 École</span>`;
        const expiryBadge = subscriptionBadgeHtml(s); // toujours affiché, même sans date d'expiration
        return `<div class="school-card"><div class="school-card-header">
            <div><strong>🏫 ${s.name}</strong> <span class="school-city">${s.city}</span> ${orgBadge} <span class="school-city">${classes} classe(s)</span> <span class="school-city">${langBadge}</span> ${expiryBadge}</div>
            <div>${s.code ? `<span class="code-badge" style="margin-inline-end:8px">🔑 ${s.code}</span>` : `<button onclick="supGenerateSchoolCode('${id}')" class="btn-sm-add" style="margin-inline-end:8px">🔑 Générer un code</button>`}<span class="school-city" style="color:var(--text-light)">${s.adminEmail||""}</span> <button onclick="supResetAdminPassword('${id}','${s.adminEmail||""}')" class="btn-sm-add" style="margin-inline-end:8px" title="Réinitialiser le mot de passe du directeur">🔑 Reset mdp directeur</button> <button onclick="supEditFeatures('${id}')" class="btn-sm-add" style="margin-inline-end:8px" title="Fonctionnalités à la carte (personnalisation payante)">⚙️ Fonctionnalités</button><button onclick="supDeleteSchool('${id}')" class="btn-delete">🗑️</button></div>
        </div></div>`;}).join("");
}

// Interface simple pour activer/régler les fonctionnalités à la carte d'une école/famille.
// ✏️ À étoffer au fur et à mesure : chaque nouvelle fonctionnalité à la carte ajoute juste
// une question ici, sans dupliquer le code de l'appli elle-même.
// ✅ Les directeurs n'ont pas de code d'activation permanent comme les profs — leur mot de passe
// est fixé une fois à la création. Ce bouton comble ce manque : génère un nouveau mot de passe
// et l'écrase directement, sans avoir besoin de connaître l'ancien.
// ============================================================
//  🗂️ SUPER ADMIN : fiches et registre des écoles
//  Le mot de passe d'un directeur n'est JAMAIS gardé lisible dans la base :
//  il figure seulement dans la « fiche » Excel téléchargée sur VOTRE ordinateur,
//  au moment de la création ou d'une réinitialisation.
// ============================================================
const LANG_LABELS = { "": "Arabe uniquement", fr: "Arabe + français", nl: "Arabe + néerlandais", en: "Arabe + anglais", es: "Arabe + espagnol" };
function schoolFileName(name) { return (name || "ecole").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 40); }
function schoolSheetRows(info, pwd, reason) {
    return [
["Information", "Valeur"],
        ["Document", reason],
        ["Type", info.orgType === "family" ? `Famille (formule ${familyMax(info)} enfant${familyMax(info) > 1 ? "s" : ""})` : "École"],
        ["Nom", info.name || ""], ["Ville", info.city || ""],
        ["Code école (élèves et parents)", info.code || ""],
        ["Langue", LANG_LABELS[info.uiLang || ""] || ""],
        ["E-mail du directeur", info.adminEmail || ""],
        ["Mot de passe du directeur", pwd],
        ["Début d'accès", isIsoDate(info.accessStart) ? isoToFr(info.accessStart) : "—"],
        ["Fin d'abonnement", isIsoDate(info.accessExpiry) ? isoToFr(info.accessExpiry) : "—"],
        ["Adresse de l'appli", APP_URL],
        ["Fiche créée le", new Date().toLocaleString("fr-BE")],
        ["⚠️", "Document confidentiel : à garder sur votre ordinateur ou à remettre au directeur. Ne pas le publier."]];
}
function schoolSheetName(info) { return `fiche_${schoolFileName(info.name)}_${todayLocalIso()}`; }
// Fenêtre « fiche » : le mot de passe s'affiche, et la fiche se télécharge par un CLIC
// (un téléchargement automatique est souvent bloqué par le navigateur à partir du deuxième).
function showSchoolSheetModal(info, pwd, reason) {
    window._pendingSheet = { info, pwd, reason };
    document.getElementById("sheet-modal")?.remove();
    const m = document.createElement("div");
    m.id = "sheet-modal";
    m.style.cssText = "position:fixed;inset:0;z-index:10050;background:rgba(20,16,50,.55);display:flex;align-items:center;justify-content:center;padding:16px";
    m.innerHTML = `<div dir="ltr" style="background:#fff;border-radius:20px;max-width:420px;width:100%;padding:24px;text-align:center;font-family:Tajawal,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.3)">
        <div style="font-size:42px">🗂️</div>
        <h3 style="margin:6px 0 4px;color:#2A2361">${reason}</h3>
        <p style="margin:0 0 14px;color:#555">${(info.name || "").replace(/</g, "&lt;")} — ${(info.adminEmail || "").replace(/</g, "&lt;")}</p>
        <div style="background:#f1effb;border-radius:14px;padding:12px;margin-bottom:16px"><div style="font-size:13px;color:#666">Mot de passe du directeur</div>
            <div style="font-size:24px;font-weight:900;letter-spacing:1px;color:#2A2361;user-select:all">${String(pwd).replace(/</g, "&lt;")}</div></div>
        <a id="sheet-dl-link" class="login-btn" style="display:block;margin:0 0 10px;text-decoration:none;box-sizing:border-box" href="#" onclick="sheetDownloadClicked()">📥 Télécharger la fiche Excel</a>
        <button class="btn-secondary" style="width:100%;margin-bottom:10px" onclick="copyPendingSheet()">📋 Copier les informations</button>
        <button class="btn-secondary" style="width:100%" onclick="document.getElementById('sheet-modal').remove()">Fermer</button>
        <p id="sheet-msg" style="font-size:12px;color:#888;margin:10px 0 0">La fiche arrive dans votre dossier Téléchargements. Gardez-la sur votre ordinateur.</p>
    </div>`;
    document.body.appendChild(m);
    // Lien de téléchargement préparé à l'avance : le clic de l'utilisateur télécharge directement le fichier
    const rows = schoolSheetRows(info, pwd, reason), base = schoolSheetName(info), a = document.getElementById("sheet-dl-link");
    try {
        if (typeof XLSX === "undefined") throw new Error("no xlsx");
        const ws = XLSX.utils.aoa_to_sheet(rows);
        ws["!cols"] = [{ wch: 32 }, { wch: 60 }];
        const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Fiche");
        const buf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
        a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
        a.download = base + ".xlsx";
    } catch (e) {
        const csv = "\uFEFF" + rows.map(r => r.map(c => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
        a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
        a.download = base + ".csv";
    }
}
window.excelFileChosen = (input) => {
    const span = document.getElementById("excel-file-name");
    if (span) span.textContent = input.files && input.files[0] ? "📄 " + input.files[0].name : bi("لم يُختر أيّ ملف", "noFileChosen");
};
window.sheetDownloadClicked = () => {
    const msg = document.getElementById("sheet-msg");
    if (msg) msg.innerHTML = "✅ Téléchargement lancé. <b>Rien n'apparaît ?</b> Appuyez sur <b>Ctrl + J</b> pour voir vos téléchargements, ou utilisez « 📋 Copier les informations » puis collez dans le Bloc-notes.";
};
window.copyPendingSheet = async () => {
    const p = window._pendingSheet; if (!p) return;
    const text = schoolSheetRows(p.info, p.pwd, p.reason).slice(1).map(r => `${r[0]} : ${r[1]}`).join("\n");
    const msg = document.getElementById("sheet-msg");
    try { await navigator.clipboard.writeText(text); }
    catch (e) {
        const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select();
        try { document.execCommand("copy"); } catch (_) {} t.remove();
    }
    if (msg) msg.innerHTML = "📋 Informations copiées. Ouvrez le <b>Bloc-notes</b>, faites <b>Ctrl + V</b>, puis enregistrez le fichier.";
};

// Registre de toutes les écoles et familles (sans aucun mot de passe)
window.exportSchoolsRegistry = async () => {
    const schools = await getSchools();
    const rows = [["Nom", "Type", "Formule famille", "Ville", "Code école", "Langue", "E-mail directeur", "Classes", "Élèves", "Début d'accès", "Fin d'abonnement", "Créée le"]];
    Object.values(schools).sort((a, b) => (a.name || "").localeCompare(b.name || "")).forEach(s => {
        const fam = s.orgType === "family";
        rows.push([s.name || "", fam ? "Famille" : "École", fam ? `${familyCount(s)} / ${familyMax(s)}` : "",
            s.city || "", s.code || "", LANG_LABELS[s.uiLang || ""] || "", s.adminEmail || "",
            Object.keys(s.classes || {}).length, familyCount(s),
            isIsoDate(s.accessStart) ? isoToFr(s.accessStart) : "", isIsoDate(s.accessExpiry) ? isoToFr(s.accessExpiry) : "",
            s.createdAt ? new Date(s.createdAt).toLocaleDateString("fr-BE") : ""]);
    });
    downloadTable(rows, `registre_ecoles_${todayLocalIso()}`, "Écoles");
};

window.supResetAdminPassword = async (schoolId, adminEmail) => {
    if (!adminEmail) { alert("Aucun email admin enregistré pour cette école."); return; }
    if (!confirm(`Réinitialiser le mot de passe de "${adminEmail}" ?\n\nL'ancien mot de passe ne fonctionnera plus.`)) return;
    const newPwd = "Reset-" + Math.random().toString(36).slice(-6);
    await setDoc(doc(db, "school_admins", adminEmail), { password: btoa(newPwd) }, { merge: true });
    let info = { adminEmail };
    try { info = { ...((await getDoc(doc(db, "ecoles", schoolId))).data() || {}), adminEmail }; } catch (e) {}
    showSchoolSheetModal(info, newPwd, "Réinitialisation du mot de passe");
};

window.supEditFeatures = async (schoolId) => {
    const school = (await getDoc(doc(db, "ecoles", schoolId))).data();
    const current = school.features || {};

    const currentMsg = current.customWelcomeMessage || "";
    const newMsg = prompt(
        `Personnalisation pour "${school.name}"\n\nMessage de bienvenue personnalisé (laisser vide pour désactiver) :`,
        currentMsg
    );
    if (newMsg === null) return; // annulé

    const seriesOn = confirm(
        `Option PREMIUM « Lecture en série des syllabes » (onglet الحركات) pour "${school.name}" :\n\n` +
        `Actuellement : ${current.syllableSeries ? "✅ ACTIVÉE" : "❌ désactivée"}\n\n` +
        `OK = activer   ·   Annuler = désactiver`
    );

    // Demande une date, la valide, et redemande tant qu'elle est invalide. Annuler = null.
    const askDate = (label, currentValue) => {
        let shown = isIsoDate(currentValue) ? isoToFr(currentValue) : ""; // une ancienne valeur invalide n'est pas pré-remplie
        while (true) {
            const answer = prompt(`${label}\n(format JJ/MM/AAAA — laisser VIDE = aucune restriction)`, shown);
            if (answer === null) return null;
            const parsed = parseDateInput(answer);
            if (parsed.ok) return parsed;
            alert(`❌ "${answer}" n'est pas une date valide.\n\nExemples acceptés : 31/12/2026  ou  2026-12-31\nPour ne mettre AUCUNE date, laissez le champ vide.`);
            shown = answer;
        }
    };
    const startResult = askDate("Date de DÉBUT d'accès :", school.accessStart);
    if (startResult === null) return;
    const expiryResult = askDate("Date d'EXPIRATION de l'abonnement :", school.accessExpiry);
    if (expiryResult === null) return;
    if (startResult.iso && expiryResult.iso && expiryResult.iso < startResult.iso) {
        alert("❌ La date d'expiration est AVANT la date de début : rien n'a été enregistré.");
        return;
    }

    // 👨‍👩‍👧 Formule famille (1 à 5 enfants) — au-delà de 5, c'est la version école
    let maxChildren = school.maxChildren;
    if (school.orgType === "family") {
        while (true) {
            const ans = prompt(`Formule famille pour "${school.name}" : nombre maximum d'enfants (1 à 5).\nActuellement : ${familyMax(school)} — inscrits : ${familyCount(school)}\n(Au-delà de 5 enfants : version école)`, String(familyMax(school)));
            if (ans === null) return;
            const n = Number(String(ans).trim());
            if (Number.isInteger(n) && n >= 1 && n <= FAMILY_MAX_LIMIT) {
                if (n < familyCount(school) && !confirm(`⚠️ ${familyCount(school)} enfants sont déjà inscrits, plus que la formule ${n}.\nIls gardent leur accès, mais aucun enfant ne pourra être ajouté.\nContinuer ?`)) continue;
                maxChildren = n; break;
            }
            alert("❌ Entrez un nombre entre 1 et 5.");
        }
    }
    const features = { ...current, customWelcomeMessage: newMsg.trim() || null, syllableSeries: seriesOn || null };
    // Nettoyer les clés vides pour garder le document propre
    Object.keys(features).forEach(k => { if (!features[k]) delete features[k]; });

    await setDoc(doc(db, "ecoles", schoolId), {
        features,
        accessStart: startResult.iso,
        accessExpiry: expiryResult.iso,
        ...(school.orgType === "family" ? { maxChildren } : {})
    }, { merge: true });
    alert("✅ Fonctionnalités et dates mises à jour pour " + school.name);
};

window.supGenerateSchoolCode = async (schoolId) => {
    const existingSchools = await getSchools();
    const existingCodes = new Set(Object.values(existingSchools).map(s => (s.code || "").toUpperCase()));
    let schoolCode;
    do { schoolCode = "ECO-" + Math.floor(1000 + Math.random() * 9000); } while (existingCodes.has(schoolCode));
    await setDoc(doc(db,"ecoles",schoolId), { code: schoolCode }, { merge: true });
    await supLoadSchools();
};

window.supAddSchool=async()=>{
    const name=document.getElementById("sup-school-name").value.trim();
    const city=document.getElementById("sup-school-city").value.trim();
    const email=document.getElementById("sup-admin-email").value.trim().toLowerCase();
    const pwd=document.getElementById("sup-admin-pwd").value;
    const uiLang=document.getElementById("sup-school-lang").value; // "" | "fr" | "nl" | "en" | "es" — figé à la création
    const orgType=document.getElementById("sup-org-type").value; // "school" | "family" — figé à la création, comme la langue
    const maxChildren = orgType === "family" ? Number(document.getElementById("sup-family-max").value) || FAMILY_MAX_DEFAULT : null; // formule famille
    const accessStart = document.getElementById("sup-school-start").value || null;   // "YYYY-MM-DD" ou null = pas de restriction de début
    const accessExpiry = document.getElementById("sup-school-expiry").value || null; // "YYYY-MM-DD" ou null = pas d'expiration
    if(!name||!city||!email||!pwd){alert("Tous les champs sont requis");return;}
    const schoolId="school_"+Date.now();
    // ✅ Génère un code d'école unique (ex: ECO-4821) que les élèves saisiront pour rejoindre l'école,
    // sans jamais voir la liste des autres écoles.
    const existingSchools = await getSchools();
    const existingCodes = new Set(Object.values(existingSchools).map(s => (s.code || "").toUpperCase()));
    let schoolCode;
    do { schoolCode = "ECO-" + Math.floor(1000 + Math.random() * 9000); } while (existingCodes.has(schoolCode));
    await setDoc(doc(db,"ecoles",schoolId),{name,city,code:schoolCode,uiLang,orgType,...(maxChildren?{maxChildren}:{}),accessStart,accessExpiry,adminEmail:email,classes:{},createdAt:new Date().toISOString()});
    await setDoc(doc(db,"school_admins",email),{email,schoolId,password:btoa(pwd),createdAt:new Date().toISOString()});
    const langLabel = {fr:"🇫🇷 Français",nl:"🇳🇱 Néerlandais",en:"🇬🇧 Anglais",es:"🇪🇸 Espagnol"}[uiLang] || "🇸🇦 Arabe uniquement";
    const res=document.getElementById("sup-school-result");
    res.innerHTML=`✅ ${orgType==="family"?`Famille créée ! (formule ${maxChildren} enfant${maxChildren>1?"s":""})`:"École créée !"}<br>🏫 <strong>${name}</strong> - ${city}<br>🔑 Code école (à donner aux élèves) : <strong style="color:#e67e22;font-size:18px">${schoolCode}</strong><br>🌐 Langue : <strong>${langLabel}</strong><br>📧 Admin: <strong>${email}</strong><br>🔑 Mot de passe: <strong>${pwd}</strong>`;
    res.classList.remove("hidden");
    // 🗂️ Fiche Excel téléchargée sur l'ordinateur du Super Admin (seul endroit où le mot de passe reste lisible)
    showSchoolSheetModal({ name, city, code: schoolCode, uiLang, orgType, maxChildren, accessStart, accessExpiry, adminEmail: email }, pwd, orgType === "family" ? "Création d'une famille" : "Création d'une école");
    ["sup-school-name","sup-school-city","sup-admin-email","sup-admin-pwd"].forEach(id=>document.getElementById(id).value="");
    document.getElementById("sup-school-lang").value="";
    await supLoadSchools();
};

window.supDeleteSchool=async id=>{
    if(!confirm("Supprimer cette école et toutes ses données ?"))return;
    await deleteDoc(doc(db,"ecoles",id));await supLoadSchools();
};

async function supLoadStats(){
    const all=await getAllStudents();const schools=await getSchools();const entries=Object.entries(all);
    const avg=entries.length>0?Math.round(entries.reduce((a,[,d])=>a+(d.learned.length/lettres.length*100),0)/entries.length):0;
    document.getElementById("sup-summary").innerHTML=`
        <div class="summary-card"><div class="s-num">${Object.keys(schools).length}</div><div class="s-label">Écoles</div></div>
        <div class="summary-card"><div class="s-num">${entries.length}</div><div class="s-label">${bi("مجموع الطلاب","statStudentsTotal")}</div></div>
        <div class="summary-card"><div class="s-num">${avg}%</div><div class="s-label">${bi("التقدم المتوسط","statAvgProgress")}</div></div>
        <div class="summary-card"><div class="s-num">${entries.filter(([,d])=>d.learned.length===lettres.length).length}</div><div class="s-label">${bi("المكتملون","statFinished")}</div></div>`;
    document.getElementById("sup-tbody").innerHTML=entries.length===0
        ?`<tr><td colspan="7" style="color:#777;padding:20px">Aucun élève</td></tr>`
        :entries.map(([id,data])=>{
            // Extract real name: ID = schoolId_classId_Firstname Lastname
            // schoolId starts with "school_", classId starts with "class_"
            const school=schools[data.schoolId];
            const cls=school?.classes?.[data.classId]?.name||"?";
            // Get name by removing schoolId and classId prefix
            let name = id;
            if(data.schoolId && data.classId) {
                const prefix = data.schoolId + "_" + data.classId + "_";
                if(id.startsWith(prefix)) name = id.slice(prefix.length);
                else name = id.split("_").slice(4).join(" ") || id.split("_").slice(2).join(" ");
            } else {
                name = id.split("_").slice(2).join(" ");
            }
            const pct=Math.round(data.learned.length/lettres.length*100);
            const sc=data.quizScores||[];
            const avgS=sc.length>0?Math.round(sc.reduce((a,s)=>a+(s.score/s.total*100),0)/sc.length):"-";
            const date=data.lastActivity?new Date(data.lastActivity).toLocaleDateString("fr-FR"):"Jamais";
            return `<tr><td><strong>${name}</strong></td><td>${school?.name||"❓"}</td><td>${cls}</td><td><div class="progress-mini"><div class="progress-mini-bar"><div class="progress-mini-fill" style="width:${pct}%"></div></div><span>${pct}%</span></div></td><td>${avgS}${avgS!=="-"?"%":""} (${sc.length})</td><td>${date}</td><td><button class="btn-reset-student" onclick="supDeleteStudent('${id}')">🗑️</button></td></tr>`;
        }).join("");
}

// EXPORT
// Export du "registre" complet de l'école : tous les codes de connexion (prof, classe, élève, parent)
// dans un seul tableau — pour que le directeur n'ait plus besoin de tenir ce suivi à la main dans un
// fichier Excel séparé, dès la création de l'école.
// ============================================================
//  📥 EXPORTS : un vrai fichier Excel (.xlsx) qui s'ouvre directement en colonnes,
//  avec les accents et l'arabe intacts. Repli en CSV (UTF-8, « ; ») si la librairie manque.
// ============================================================
function downloadTable(rows, baseName, sheetName) {
    if (typeof XLSX !== "undefined") {
        const ws = XLSX.utils.aoa_to_sheet(rows);
        ws["!cols"] = rows[0].map((_, c) => ({ wch: Math.min(40, Math.max(10, ...rows.map(r => String(r[c] ?? "").length + 2))) }));
        ws["!autofilter"] = { ref: ws["!ref"] };
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, (sheetName || "Registre").slice(0, 31));
        XLSX.writeFile(wb, baseName + ".xlsx");
        return;
    }
    const csv = "\uFEFF" + rows.map(r => r.map(c => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    a.download = baseName + ".csv";
    a.click();
}

window.exportSchoolRegistry = async () => {
    if (isDemoMode) { alert("🎬 Mode démo : export désactivé.\nCette action serait possible avec un vrai compte école."); return; }
    const school = (await getDoc(doc(db, "ecoles", currentSchoolId))).data();
    const teachers = await getTeachers();
    const myTeachers = Object.entries(teachers).filter(([, d]) => d.schoolId === currentSchoolId);
    const teacherByClass = {};
    myTeachers.forEach(([, d]) => { teacherByClass[d.classId] = d; });

    const BOM = "\uFEFF";
    const header = ["École", "Code École", "Classe", "Code Classe", "Professeur", "Email Professeur", "Code Activation Prof", "Élève", "Code Élève", "Code Parent"];
    const rows = [header];

    const classes = school.classes || {};
    for (const [classId, cls] of Object.entries(classes)) {
        const t = teacherByClass[classId];
        const students = cls.students || [];
        if (students.length === 0) {
            // Garder une ligne pour la classe même sans élève, pour ne pas la perdre du registre
            rows.push([school.name, school.code, cls.name, cls.code, t?.name || "", t?.email || "", t?.activationCode || "", "", "", ""]);
            continue;
        }
        for (const fullName of students) {
            const studentId = `${currentSchoolId}_${classId}_${fullName}`;
            const data = await getStudentData(studentId);
            rows.push([school.name, school.code, cls.name, cls.code, t?.name || "", t?.email || "", t?.activationCode || "", fullName, data.pin || "", data.parentPin || ""]);
        }
    }

    downloadTable(rows, "registre_" + (school.name || "ecole").replace(/[^a-zA-Z0-9]/g, "_") + "_" + new Date().toISOString().slice(0, 10), "Registre");
};

window.exportData=async role=>{
    if(isDemoMode){alert("🎬 Mode démo : export désactivé.\nCette action serait possible avec un vrai compte école.");return;}
    const all=await getAllStudents();const schools=await getSchools();
    let entries=Object.entries(all);
    if(role==="teacher") entries=entries.filter(([,d])=>d.schoolId===currentSchoolId&&d.classId===currentClassId);
    else if(role==="school") entries=entries.filter(([,d])=>d.schoolId===currentSchoolId);
    const BOM="\uFEFF";
    const header=role==="super"?["Élève","École","Classe","Progression %","Quiz","Score moyen %","Dernière activité"]:["Élève","Classe","Progression %","Quiz","Score moyen %","Dernière activité"];
    const rows=[header,...entries.map(([id,data])=>{
        const name=extractStudentName(id,data.schoolId,data.classId);const pct=Math.round(data.learned.length/lettres.length*100);const sc=data.quizScores||[];const avg=sc.length>0?Math.round(sc.reduce((a,s)=>a+(s.score/s.total*100),0)/sc.length):"";const date=data.lastActivity?new Date(data.lastActivity).toLocaleDateString("fr-FR"):"";
        const school=schools[data.schoolId];const cls=school?.classes?.[data.classId]?.name||"?";
        if(role==="super")return[name,school?.name||"?",cls,pct,sc.length,avg,date];
        return[name,cls,pct,sc.length,avg,date];
    })];
    downloadTable(rows, "rapport_hourouf_"+new Date().toISOString().slice(0,10), "Rapport");
};

const BADGE_TRANSLATIONS = {
    fr: { main: "Bravo !", sub: "Tu as appris toutes les lettres !" },
    nl: { main: "Bravo!", sub: "Je hebt alle letters geleerd!" },
    en: { main: "Bravo!", sub: "You learned all the letters!" },
    es: { main: "¡Bravo!", sub: "¡Aprendiste todas las letras!" },
};
function showBravoBadge(){
    const b=document.getElementById("badge-bravo");
    const t = BADGE_TRANSLATIONS[currentUILang];
    document.getElementById("badge-text-main").textContent = t ? `🎉 أحسنت! / ${t.main} 🎉` : "🎉 أحسنت! 🎉";
    document.getElementById("badge-text-sub").textContent = t ? `تعلّمت كل الحروف! / ${t.sub}` : "تعلّمت كل الحروف!";
    b.classList.remove("hidden");setTimeout(()=>b.classList.add("hidden"),4000);b.onclick=()=>b.classList.add("hidden");
}

// INIT
document.addEventListener("DOMContentLoaded",async()=>{
    showScreen("screen-login");
    const studentNameEl = document.getElementById("student-name"); if(studentNameEl) studentNameEl.addEventListener("keydown",e=>{if(e.key==="Enter")window.loginStudent();});
});

// ============================================
//  EXERCICES - Fonctionnalité complète
// ============================================

// Firebase refs for exercises
const saveExercise   = async (id, data) => setDoc(doc(db, "exercices", id), data);
const getExercises   = async () => { const s = await getDocs(collection(db, "exercices")); const r = {}; s.forEach(d => r[d.id] = d.data()); return r; };
const saveSubmission = async (id, data) => setDoc(doc(db, "soumissions", id), data);
const getSubmissions = async () => { const s = await getDocs(collection(db, "soumissions")); const r = {}; s.forEach(d => r[d.id] = d.data()); return r; };

let currentExType = "letter";

// ====== TEACHER TABS ======
// ============================================================
//  👨‍👩‍👧 VERSION FAMILLE : le PARENT fait lui-même le travail du professeur
//  (exercices, travaux rendus, enregistrements, suivi), sans compte professeur à créer.
// ============================================================
function wholeGroupLabel() {
    return currentOrgType === "family" ? bi("كلّ الأبناء", "allChildren") : bi("كلّ القسم", "wholeClass");
}
function famTeachUi(on) {
    document.getElementById("btn-back-family")?.classList.toggle("hidden", !on);
    document.getElementById("fam-class-switch")?.classList.toggle("hidden", !on || (document.getElementById("fam-class-switch")?.options.length || 0) < 2);
    ["t-tab-btn-comms", "t-tab-btn-attendance", "t-tab-btn-classlist"].forEach(id => { if (on) document.getElementById(id)?.classList.add("hidden"); });
    if (!on) document.getElementById("t-tab-btn-comms")?.classList.remove("hidden");
    document.querySelector("#screen-teacher .btn-reset-all")?.classList.toggle("hidden", on);
}
window.famOpenTeaching = async () => {
    const school = (await getDoc(doc(db, "ecoles", currentSchoolId))).data() || {};
    const classes = Object.entries(school.classes || {});
    if (!classes.length) { alert(bi("أضيفوا أوّلًا مجموعة (فصلًا) وأبناءكم في تبويب الفصول", "famNeedClass")); return; }
    window._famParentMode = true;
    window._famAdminEmail = currentUser;
    currentRole = "teacher";
    if (!classes.some(([cid]) => cid === currentClassId)) currentClassId = classes[0][0];
    const sw = document.getElementById("fam-class-switch");
    if (sw) {
        sw.innerHTML = classes.map(([cid, c]) => `<option value="${cid}"${cid === currentClassId ? " selected" : ""}>📚 ${c.name}</option>`).join("");
        sw.onchange = () => { currentClassId = sw.value; const b = document.querySelector("#screen-teacher .admin-tab.active"); if (b) b.click(); };
    }
    document.getElementById("teacher-header-name").textContent = "👨‍👩‍👧 " + (school.name || "");
    famTeachUi(true);
    showScreen("screen-teacher");
    window.switchTeacherTab("t-exercises", document.getElementById("t-tab-btn-exercises"));
};
window.famBackToDashboard = async () => {
    window._famParentMode = false;
    currentRole = "schooladmin";
    if (window._famAdminEmail) currentUser = window._famAdminEmail;
    famTeachUi(false);
    showScreen("screen-schooladmin");
    await loadSchoolAdminDashboard();
};

window.switchTeacherTab = (name, btn) => {
    document.querySelectorAll(".admin-tab").forEach(b => b.classList.remove("active")); btn.classList.add("active");
    document.querySelectorAll(".admin-tab-content").forEach(t => t.classList.add("hidden"));
    document.getElementById("teacher-tab-" + name).classList.remove("hidden");
    if (name === "t-students") loadTeacherDashboard(); // ✅ Recharger avec boutons PIN
    if (name === "t-exercises") loadTeacherExercises();
    if (name === "t-submissions") loadSubmissions();
    if (name === "t-classlist") loadTeacherClassList();
    if (name === "t-attendance") initAttendanceTab();
    if (name === "t-recordings") loadRecordingsList();
    if (name === "t-comms") loadTeacherComms();
};

// ====== EXERCISE TYPE SELECT ======
window.selectExType = (type, btn) => {
    currentExType = type;
    document.querySelectorAll(".ex-type-btn").forEach(b => b.classList.remove("active")); btn.classList.add("active");
    ["letter","word","forme","free"].forEach(t => document.getElementById("ex-"+t+"-input").classList.toggle("hidden", t !== type));
};

// ====== POPULATE LETTER SELECT ======
function populateLetterSelect() {
    ["ex-letter-select","ex-forme-letter"].forEach(selId => {
        const sel = document.getElementById(selId);
        if (!sel) return;
        sel.innerHTML = `<option value="">-- ${bi("اختر حرفًا", "pickLetter")} --</option>`;
        lettres.forEach(item => sel.innerHTML += `<option value="${item.l}">${item.l} - ${item.mot}</option>`);
    });
}

// ====== POPULATE STUDENT SELECT — avec checkboxes ======
async function populateStudentSelect() {
    const container = document.getElementById("ex-target-container");
    if (!container) return;

    // FIX: charger la liste des élèves depuis le registre de la classe (Firestore ecoles)
    // pour inclure TOUS les élèves même ceux qui ne se sont jamais connectés
    let studentNames = [];
    try {
        const schoolSnap = await getDoc(doc(db, "ecoles", currentSchoolId));
        const schoolData = schoolSnap.data();
        const classData = schoolData?.classes?.[currentClassId];
        if (classData && Array.isArray(classData.students)) {
            studentNames = classData.students.sort();
        }
    } catch(e) {
        console.warn("populateStudentSelect: impossible de charger le registre", e);
    }

    // Fallback : si pas de registre, utiliser la collection eleves
    if (studentNames.length === 0) {
        const all = await getAllStudents();
        const found = Object.entries(all).filter(([id, d]) => {
            const byFields = d.schoolId === currentSchoolId && d.classId === currentClassId;
            const prefix1 = currentSchoolId + "_" + currentClassId + "_";
            const byId1 = id.startsWith(prefix1);
            const byId2 = id.includes(currentSchoolId) && id.includes(currentClassId);
            return byFields || byId1 || byId2;
        });
        studentNames = found.map(([id]) => extractStudentName(id, currentSchoolId, currentClassId)).sort();
    }

    // Construire l'ID composé pour chaque élève (format utilisé dans Firestore)
    const buildStudentId = (name) => currentSchoolId + "_" + currentClassId + "_" + name;

    container.innerHTML = `
        <div style="margin-bottom:8px">
            <label style="font-weight:600;font-size:14px">🎯 ${bi("لمن هذا التمرين؟", "assignTo")} :</label>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
            <button type="button" onclick="toggleAllStudents(true)"
                style="font-size:12px;padding:4px 10px;border-radius:20px;border:1px solid var(--primary);background:var(--primary);color:white;cursor:pointer">
                ✅ ${bi("الكلّ", "selAll")}
            </button>
            <button type="button" onclick="toggleAllStudents(false)"
                style="font-size:12px;padding:4px 10px;border-radius:20px;border:1px solid #ccc;background:white;cursor:pointer">
                ☐ ${bi("لا أحد", "selNone")}
            </button>
        </div>
        <div id="student-checkboxes" style="display:flex;flex-direction:column;gap:6px;max-height:180px;overflow-y:auto;border:1px solid #eee;border-radius:8px;padding:8px">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer">
                <input type="checkbox" value="all" id="cb-all" onchange="handleAllCheckbox(this)" checked
                    style="width:16px;height:16px;cursor:pointer">
                <span>👥 ${wholeGroupLabel()}</span>
            </label>
            ${studentNames.map(name => {
                const id = buildStudentId(name);
                return `<label style="display:flex;align-items:center;gap:8px;cursor:pointer">
                    <input type="checkbox" value="${id}" class="cb-student" onchange="handleStudentCheckbox()"
                        style="width:16px;height:16px;cursor:pointer">
                    <span>👦 ${name}</span>
                </label>`;
            }).join("")}
        </div>
    `;
}

window.toggleAllStudents = (check) => {
    document.getElementById("cb-all").checked = check;
    document.querySelectorAll(".cb-student").forEach(cb => cb.checked = check ? false : false);
    if (check) document.getElementById("cb-all").checked = true;
    handleStudentCheckbox();
};

window.handleAllCheckbox = (el) => {
    if (el.checked) document.querySelectorAll(".cb-student").forEach(cb => cb.checked = false);
};

window.handleStudentCheckbox = () => {
    const anyStudent = [...document.querySelectorAll(".cb-student")].some(cb => cb.checked);
    if (anyStudent) document.getElementById("cb-all").checked = false;
    else document.getElementById("cb-all").checked = true;
};

function getSelectedTargets() {
    const allCb = document.getElementById("cb-all");
    if (allCb && allCb.checked) return ["all"];
    const checked = [...document.querySelectorAll(".cb-student:checked")].map(cb => cb.value);
    return checked.length > 0 ? checked : ["all"];
}

// ====== CREATE EXERCISE ======
window.createExercise = async () => {
    let consigne = "", type = currentExType;
    if (type === "letter") {
        consigne = document.getElementById("ex-letter-select").value;
        if (!consigne) { alert("Choisissez une lettre"); return; }
    } else if (type === "word") {
        consigne = document.getElementById("ex-word").value.trim();
        if (!consigne) { alert("Entrez un mot"); return; }
    } else if (type === "forme") {
        const selectedLetter = document.getElementById("ex-forme-letter").value;
        if (!selectedLetter) { alert("Choisissez une lettre pour l'exercice de formes"); return; }
        // Store letter INDEX to avoid encoding issues
        const letterIdx = lettres.findIndex(l => l.l === selectedLetter);
        consigne = letterIdx >= 0 ? String(letterIdx) : "0";
    } else {
        consigne = document.getElementById("ex-free-text").value.trim();
        if (!consigne) { alert("Entrez une consigne"); return; }
    }
    const targets = getSelectedTargets();
    const deadline = document.getElementById("ex-deadline").value;

    // Créer un exercice pour chaque cible sélectionnée
    for (const target of targets) {
        const exId = "ex_" + Date.now() + "_" + Math.random().toString(36).substr(2,5);
        await saveExercise(exId, {
            type, consigne, target,
            deadline: deadline || null,
            schoolId: currentSchoolId,
            classId: currentClassId,
            teacherId: currentUser,
            createdAt: new Date().toISOString(),
            active: true
        });
    }

    // Reset form
    document.getElementById("ex-letter-select").value = "";
    document.getElementById("ex-word").value = "";
    document.getElementById("ex-free-text").value = "";
    toggleAllStudents(true);

    alert(targets[0] === "all"
        ? "✅ Exercice publié pour toute la classe !"
        : `✅ Exercice publié pour ${targets.length} élève(s) !`
    );
    await loadTeacherExercises();
};

// ====== LOAD TEACHER EXERCISES ======
async function loadTeacherExercises() {
    populateLetterSelect();
    await populateStudentSelect();
    const exs = await getExercises();
    const mine = Object.entries(exs).filter(([, e]) => e.schoolId === currentSchoolId && e.classId === currentClassId);
    const subs = await getSubmissions();
    const el = document.getElementById("teacher-exercises-list");
    if (!el) return;
    if (mine.length === 0) { el.innerHTML = `<p style="color:#777;padding:20px;text-align:center">${bi("لم يتم إنشاء أي تمرين","noExercisesCreated")}</p>`; return; }

    el.innerHTML = mine.sort((a,b) => b[1].createdAt.localeCompare(a[1].createdAt)).map(([id, ex]) => {
        const subsForEx = Object.values(subs).filter(s => s.exerciceId === id);
        const typeIcon = ex.type==="letter"?"🔤":ex.type==="word"?"📝":ex.type==="forme"?"🔀":"✏️";
        const typeLabel = ex.type==="letter"?"Lettre":ex.type==="word"?"Mot":ex.type==="forme"?"Formes":"Libre";
        const targetLabel = ex.target==="all"?"👥 "+wholeGroupLabel():`👦 ${extractStudentName(ex.target, ex.schoolId||currentSchoolId, ex.classId||currentClassId)}`;
        const deadline = ex.deadline ? `📅 ${new Date(ex.deadline).toLocaleDateString("fr-FR")}` : "";
        // For forme type, show letter name instead of index
        let consigneDisplay = ex.consigne;
        if (ex.type === "forme") {
            const idx = parseInt(ex.consigne);
            consigneDisplay = (!isNaN(idx) && idx >= 0 && idx < lettres.length)
                ? lettres[idx].l + " — " + lettres[idx].mot
                : ex.consigne;
        }
        const activeBtn = ex.active
            ? `<button onclick="toggleExercise('${id}', false)" class="btn-sm-add" style="background:#e74c3c">⏸️ Désactiver</button>`
            : `<button onclick="toggleExercise('${id}', true)" class="btn-sm-add" style="background:#27ae60">▶️ Activer</button>`;
        return `<div class="exercise-card ${ex.active ? '' : 'ex-inactive'}">
            <div class="exercise-card-header">
                <span class="ex-type-badge">${typeIcon} ${typeLabel}</span>
                <span class="ex-status-badge ${ex.active ? 'active' : 'inactive'}">${ex.active ? "✅ Actif" : "⏸️ Inactif"}</span>
            </div>
            <div class="ex-consigne">${consigneDisplay}</div>
            <div class="ex-meta">${targetLabel} &nbsp;|&nbsp; ${deadline} &nbsp;|&nbsp; 📬 ${subsForEx.length} rendu(s)</div>
            <div class="ex-actions">
                ${activeBtn}
                <button onclick="deleteExercise('${id}')" class="btn-delete">🗑️ Supprimer</button>
            </div>
        </div>`;
    }).join("");
}

window.toggleExercise = async (id, active) => {
    const snap = await getDoc(doc(db, "exercices", id));
    if (snap.exists()) {
        await setDoc(doc(db, "exercices", id), { ...snap.data(), active });
        await loadTeacherExercises();
    }
};

window.deleteExercise = async id => {
    if (!confirm("Supprimer cet exercice ?")) return;
    await deleteDoc(doc(db, "exercices", id));
    await loadTeacherExercises();
};

// ====== COMMUNICATION (annonces diffusées + messages directs) ======
// Stockage simple, cohérent avec le système existant "parentMessages" :
// - Annonces du directeur : tableau `announcements` dans le document de l'école
// - Messages directeur ↔ prof : tableau `thread` dans le document du prof (profs/{email})
// - Messages directeur ↔ parent : tableau `thread` dans le document de l'élève (eleves/{id})

function threadHtml(thread, mySide) {
    if (!thread || thread.length === 0) return `<p style="color:#777;padding:14px;text-align:center;font-size:13px">${bi("لا توجد رسائل بعد، ابدأ المحادثة ✍️","noMessagesYet")}</p>`;
    return thread.map(m => `
        <div style="display:flex;justify-content:${m.from === mySide ? "flex-end" : "flex-start"};margin-bottom:8px">
            <div style="max-width:78%;padding:8px 13px;border-radius:14px;background:${m.from === mySide ? "var(--primary)" : "#f0f0f0"};color:${m.from === mySide ? "#fff" : "#333"}">
                <p style="margin:0;font-size:14px;white-space:pre-wrap">${m.text}</p>
                <p style="margin:3px 0 0;font-size:10px;opacity:0.7">${new Date(m.date).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})}</p>
            </div>
        </div>`).join("");
}

// ---------- CÔTÉ DIRECTEUR ----------
async function loadDirectorComms() {
    const school = (await getDoc(doc(db,"ecoles",currentSchoolId))).data();
    const anns = (school.announcements || []).map((a,i) => ({...a, i})).slice().reverse();
    const annEl = document.getElementById("dir-announcements-list");
    if (annEl) {
        annEl.innerHTML = anns.length === 0
            ? `<p style="color:#777;padding:10px">${bi("لا توجد إعلانات بعد","noAnnouncementsYet")}</p>`
            : anns.map(a => `
                <div style="border-bottom:1px solid #f0f0f0;padding:10px 0">
                    <p style="font-size:12px;color:#888;margin:0 0 4px">${a.target === "teachers" ? "👩‍🏫 " + bi("للمعلمين","forTeachers") : "👪 " + bi("لأولياء الأمور","forParents")} · ${new Date(a.date).toLocaleDateString("fr-FR")}</p>
                    <p style="margin:0 0 6px;white-space:pre-wrap">${a.text}</p>
                    <button onclick="deleteAnnouncement(${a.i})" class="btn-delete" style="padding:4px 10px;font-size:12px">🗑️ ${bi("حذف","delete")}</button>
                </div>`).join("");
    }

    const teachers = await getTeachers();
    const myTeachers = Object.entries(teachers).filter(([,d]) => d.schoolId === currentSchoolId);
    const teacherSel = document.getElementById("dir-teacher-select");
    if (teacherSel) {
        const prevVal = teacherSel.value;
        teacherSel.innerHTML = `<option value="">-- ${bi("اختر معلمًا","chooseTeacher")} --</option>` +
            myTeachers.map(([email,d]) => `<option value="${email}">${d.name || email}</option>`).join("");
        teacherSel.value = prevVal;
    }

    const students = await getAllStudents();
    const prefix = `${currentSchoolId}_`;
    const myStudents = Object.entries(students).filter(([id]) => id.startsWith(prefix));
    const studentSel = document.getElementById("dir-student-select");
    if (studentSel) {
        const prevVal = studentSel.value;
        studentSel.innerHTML = `<option value="">-- ${bi("اختر تلميذًا","chooseStudent")} --</option>` +
            myStudents.map(([id,d]) => `<option value="${id}">${id.slice(prefix.length)} (${d.classId || ""})</option>`).join("");
        studentSel.value = prevVal;
    }

    await window.dirLoadTeacherThread();
    await window.dirLoadParentThread();

    // Marquer les réponses comme vues (réinitialise le badge)
    await updateDoc(doc(db,"school_admins",currentUser), { dirThreadLastSeen: new Date().toISOString() });
    const badge = document.getElementById("dir-comms-badge");
    if (badge) badge.classList.add("hidden");
}

window.sendAnnouncement = async (target) => {
    const ta = document.getElementById("ann-compose-text");
    const text = ta.value.trim();
    if (!text) return;
    const ref = doc(db,"ecoles",currentSchoolId);
    const school = (await getDoc(ref)).data();
    const anns = school.announcements || [];
    anns.push({ text, date: new Date().toISOString(), target, authorName: school.name ? ("إدارة " + school.name) : "الإدارة" });
    await updateDoc(ref, { announcements: anns });
    ta.value = "";
    await loadDirectorComms();
};

window.deleteAnnouncement = async (index) => {
    if (!confirm(bi("حذف هذا الإعلان؟","confirmDeleteAnn"))) return;
    const ref = doc(db,"ecoles",currentSchoolId);
    const school = (await getDoc(ref)).data();
    const anns = school.announcements || [];
    anns.splice(index, 1);
    await updateDoc(ref, { announcements: anns });
    await loadDirectorComms();
};

window.dirLoadTeacherThread = async () => {
    const email = document.getElementById("dir-teacher-select")?.value;
    const box = document.getElementById("dir-thread-box-teacher");
    if (!box) return;
    if (!email) { box.innerHTML = ""; return; }
    const d = (await getDoc(doc(db,"profs",email))).data() || {};
    box.innerHTML = threadHtml(d.thread || [], "director");
};

window.dirSendTeacherMsg = async () => {
    const email = document.getElementById("dir-teacher-select")?.value;
    const ta = document.getElementById("dir-thread-input-teacher");
    const text = ta.value.trim();
    if (!email || !text) return;
    const ref = doc(db,"profs",email);
    const d = (await getDoc(ref)).data() || {};
    const thread = d.thread || [];
    thread.push({ from: "director", text, date: new Date().toISOString() });
    await updateDoc(ref, { thread });
    ta.value = "";
    await window.dirLoadTeacherThread();
};

window.dirLoadParentThread = async () => {
    const id = document.getElementById("dir-student-select")?.value;
    const box = document.getElementById("dir-thread-box-parent");
    if (!box) return;
    if (!id) { box.innerHTML = ""; return; }
    const d = await getStudentData(id);
    box.innerHTML = threadHtml(d.thread || [], "director");
};

window.dirSendParentMsg = async () => {
    const id = document.getElementById("dir-student-select")?.value;
    const ta = document.getElementById("dir-thread-input-parent");
    const text = ta.value.trim();
    if (!id || !text) return;
    const d = await getStudentData(id);
    d.thread = d.thread || [];
    d.thread.push({ from: "director", text, date: new Date().toISOString() });
    await saveStudentData(id, d);
    ta.value = "";
    await window.dirLoadParentThread();
};

async function computeDirCommsUnread() {
    const admin = (await getDoc(doc(db,"school_admins",currentUser))).data() || {};
    const lastSeen = admin.dirThreadLastSeen || "1970-01-01T00:00:00.000Z";
    let count = 0;
    const teachers = await getTeachers();
    Object.entries(teachers).filter(([,d]) => d.schoolId === currentSchoolId).forEach(([,d]) => {
        const th = d.thread || [];
        if (th.length && th[th.length-1].from === "teacher" && th[th.length-1].date > lastSeen) count++;
    });
    const students = await getAllStudents();
    const prefix = `${currentSchoolId}_`;
    Object.entries(students).filter(([id]) => id.startsWith(prefix)).forEach(([,d]) => {
        const th = d.thread || [];
        if (th.length && th[th.length-1].from === "parent" && th[th.length-1].date > lastSeen) count++;
    });
    return count;
}

async function updateDirCommsBadge() {
    const n = await computeDirCommsUnread();
    const badge = document.getElementById("dir-comms-badge");
    if (badge) { badge.textContent = n; badge.classList.toggle("hidden", n === 0); }
}

// ---------- CÔTÉ PROFESSEUR ----------
async function loadTeacherComms() {
    const school = (await getDoc(doc(db,"ecoles",currentSchoolId))).data() || {};
    const anns = (school.announcements || []).filter(a => a.target === "teachers").slice().reverse();
    const annEl = document.getElementById("teacher-announcements-list");
    if (annEl) {
        annEl.innerHTML = anns.length === 0
            ? `<p style="color:#777;padding:10px">${bi("لا توجد إعلانات","noAnnouncementsYet")}</p>`
            : anns.map(a => `
                <div style="border-bottom:1px solid #f0f0f0;padding:10px 0">
                    <p style="font-size:12px;color:#888;margin:0 0 4px">📢 ${a.authorName || ""} · ${new Date(a.date).toLocaleDateString("fr-FR")}</p>
                    <p style="margin:0;white-space:pre-wrap">${a.text}</p>
                </div>`).join("");
    }

    const ref = doc(db,"profs",currentUser);
    const data = (await getDoc(ref)).data() || {};
    const box = document.getElementById("teacher-thread-box");
    if (box) box.innerHTML = threadHtml(data.thread || [], "teacher");

    await updateDoc(ref, { annLastSeen: new Date().toISOString(), threadLastSeen: new Date().toISOString() });
    const badge = document.getElementById("teacher-comms-badge");
    if (badge) badge.classList.add("hidden");
}

window.teacherSendMsg = async () => {
    const ta = document.getElementById("teacher-thread-input");
    const text = ta.value.trim();
    if (!text) return;
    const ref = doc(db,"profs",currentUser);
    const d = (await getDoc(ref)).data() || {};
    const thread = d.thread || [];
    thread.push({ from: "teacher", text, date: new Date().toISOString() });
    await updateDoc(ref, { thread });
    ta.value = "";
    await loadTeacherComms();
};

async function updateTeacherCommsBadge() {
    if (window._famParentMode) return; // version famille : pas de messagerie professeur ↔ direction
    const data = (await getDoc(doc(db,"profs",currentUser))).data() || {};
    const school = (await getDoc(doc(db,"ecoles",currentSchoolId))).data() || {};
    const annLastSeen = data.annLastSeen || "1970-01-01T00:00:00.000Z";
    const threadLastSeen = data.threadLastSeen || "1970-01-01T00:00:00.000Z";
    let n = (school.announcements || []).filter(a => a.target === "teachers" && a.date > annLastSeen).length;
    const th = data.thread || [];
    if (th.length && th[th.length-1].from === "director" && th[th.length-1].date > threadLastSeen) n++;
    const badge = document.getElementById("teacher-comms-badge");
    if (badge) { badge.textContent = n; badge.classList.toggle("hidden", n === 0); }
}

// ---------- CÔTÉ PARENT ----------
window.parentSendMsg = async () => {
    const ta = document.getElementById("parent-thread-input");
    const text = ta.value.trim();
    if (!text || !currentUser) return;
    const d = await getStudentData(currentUser);
    d.thread = d.thread || [];
    d.thread.push({ from: "parent", text, date: new Date().toISOString() });
    await saveStudentData(currentUser, d);
    ta.value = "";
    await loadParentDashboard(currentUser, document.getElementById("parent-student-name").textContent);
};


let recordingsCache = [];
let recordingsFilter = { status: "all", type: "all" };

async function loadRecordingsList() {
    const all = await getAllStudents();
    const mine = Object.entries(all).filter(([id, d]) => {
        const byF = d.schoolId === currentSchoolId && d.classId === currentClassId;
        const byId = id.includes(currentSchoolId) && id.includes(currentClassId);
        return byF || byId;
    });

    // Rassembler tous les enregistrements (sous-collection par élève), avec le nom de l'élève
    const items = [];
    await Promise.all(mine.map(async ([id, d]) => {
        const prefix = `${currentSchoolId}_${currentClassId}_`;
        const name = id.startsWith(prefix) ? id.slice(prefix.length) : id;
        const snap = await getDocs(collection(db, "eleves", id, "recordings"));
        snap.forEach(docSnap => {
            const r = docSnap.data();
            if (r.status === "parent") return; // pas encore transmis par les parents
            items.push({ studentId: id, name, recordingId: docSnap.id, ...r });
        });
    }));
    items.sort((a, b) => b.date.localeCompare(a.date));
    recordingsCache = items;

    const badge = document.getElementById("recordings-badge");
    const unreviewed = items.filter(i => !i.reviewed).length;
    if (badge) { badge.textContent = unreviewed; badge.classList.toggle("hidden", unreviewed === 0); }

    renderRecordingsList();
}

window.setRecordingsFilter = (kind, value, btn) => {
    recordingsFilter[kind] = value;
    const container = kind === "status" ? "rec-status-filters" : "rec-type-filters";
    document.querySelectorAll(`#${container} .vocab-filter-btn`).forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    renderRecordingsList();
};

function renderRecordingsList() {
    const el = document.getElementById("recordings-list");
    if (!el) return;

    let items = recordingsCache;
    if (recordingsFilter.status === "unreviewed") items = items.filter(i => !i.reviewed);
    if (recordingsFilter.type !== "all") items = items.filter(i => i.type === recordingsFilter.type);

    if (items.length === 0) {
        el.innerHTML = `<p style="color:#777;padding:20px;text-align:center">${bi("لا توجد تسجيلات بعد","noRecordingsYet")}</p>`;
        return;
    }

    // Regrouper par élève : celui avec le plus d'enregistrements non-écoutés en premier
    const byStudent = new Map();
    items.forEach(it => {
        if (!byStudent.has(it.studentId)) byStudent.set(it.studentId, { name: it.name, items: [] });
        byStudent.get(it.studentId).items.push(it);
    });
    const students = [...byStudent.values()].sort((a, b) => {
        const unA = a.items.filter(i => !i.reviewed).length, unB = b.items.filter(i => !i.reviewed).length;
        return unB - unA || a.name.localeCompare(b.name);
    });

    const typeIcons = { quran: "📖", vocab: "🔤", letter: "✏️" };
    el.innerHTML = students.map(st => {
        const unCount = st.items.filter(i => !i.reviewed).length;
        return `
        <details class="submission-group" ${unCount > 0 ? "open" : ""} style="margin-bottom:14px;border:1px solid #eee;border-radius:12px;padding:10px 14px">
            <summary style="cursor:pointer;font-weight:800;color:var(--primary);display:flex;align-items:center;gap:8px">
                👤 ${st.name}
                <span style="font-size:13px;color:#888;font-weight:400">(${st.items.length})</span>
                ${unCount > 0 ? `<span class="notif-badge">${unCount}</span>` : ""}
            </summary>
            <div style="margin-top:10px">
                ${st.items.map(it => `
                    <div style="opacity:${it.reviewed ? 0.6 : 1};padding:10px 0;border-top:1px solid #f0f0f0">
                        <h4 style="font-size:15px;margin:0 0 4px">${typeIcons[it.type] || "🎙️"} ${it.itemLabel} ${it.refText ? "— " + it.refText : ""}</h4>
                        <p style="font-size:12px;color:#888;margin:0 0 8px">📅 ${new Date(it.date).toLocaleDateString("fr-FR")} ${it.reviewed ? "· ✅ " + bi("تمّت المراجعة","reviewed") : ""}</p>
                        <audio src="${it.url}" controls style="width:100%;margin-bottom:8px" onplay="boostPlayer(this)"></audio>
                        <div style="display:flex;gap:8px">
                            ${!it.reviewed ? `<button onclick="markRecordingReviewed('${it.studentId}', '${it.recordingId}')" class="btn-admin-add" style="padding:6px 14px;font-size:13px">✅ ${bi("وضع علامة كمُراجَع","markReviewed")}</button>` : ""}
                            <button onclick="deleteRecording('${it.studentId}', '${it.recordingId}')" class="btn-delete" style="padding:6px 14px;font-size:13px">🗑️ ${bi("حذف","delete")}</button>
                        </div>
                    </div>
                `).join("")}
            </div>
        </details>`;
    }).join("");
}

window.markRecordingReviewed = async (studentId, recordingId) => {
    await updateDoc(doc(db, "eleves", studentId, "recordings", recordingId), { reviewed: true });
    const it = recordingsCache.find(i => i.studentId === studentId && i.recordingId === recordingId);
    if (it) it.reviewed = true;
    const badge = document.getElementById("recordings-badge");
    const unreviewed = recordingsCache.filter(i => !i.reviewed).length;
    if (badge) { badge.textContent = unreviewed; badge.classList.toggle("hidden", unreviewed === 0); }
    renderRecordingsList();
};

window.deleteRecording = async (studentId, recordingId) => {
    if (!confirm(bi("حذف هذا التسجيل؟","confirmDeleteRecording"))) return;
    await deleteDoc(doc(db, "eleves", studentId, "recordings", recordingId));
    recordingsCache = recordingsCache.filter(i => !(i.studentId === studentId && i.recordingId === recordingId));
    const badge = document.getElementById("recordings-badge");
    const unreviewed = recordingsCache.filter(i => !i.reviewed).length;
    if (badge) { badge.textContent = unreviewed; badge.classList.toggle("hidden", unreviewed === 0); }
    renderRecordingsList();
};


async function loadSubmissions() {
    const subs = await getSubmissions();
    const exs = await getExercises();
    const mine = Object.entries(subs).filter(([, s]) => s.schoolId === currentSchoolId && s.classId === currentClassId);
    const el = document.getElementById("submissions-list");
    if (!el) return;

    // Update badge
    const newSubs = mine.filter(([, s]) => !s.seen);
    const badge = document.getElementById("submissions-badge");
    if (badge) { badge.textContent = newSubs.length; badge.classList.toggle("hidden", newSubs.length === 0); }

    if (mine.length === 0) { el.innerHTML = `<p style="color:#777;padding:20px;text-align:center">${bi("لا يوجد عمل مُسلَّم","noSubmissions")}</p>`; return; }

    // Group by exercise
    const grouped = {};
    mine.forEach(([id, s]) => {
        if (!grouped[s.exerciceId]) grouped[s.exerciceId] = [];
        grouped[s.exerciceId].push([id, s]);
    });

    el.innerHTML = Object.entries(grouped).map(([exId, submissions]) => {
        const ex = exs[exId];
        if (!ex) return "";
        const typeIcon = ex?.type==="letter"?"🔤":ex?.type==="word"?"📝":"✏️";
        // ✅ CORRECTION : convertir index en lettre pour type forme
        let titreEx = ex?.consigne || "Exercice supprimé";
        if (ex?.type === "forme") {
            const idx = parseInt(ex.consigne);
            titreEx = (!isNaN(idx) && idx >= 0 && idx < lettres.length)
                ? lettres[idx].l + " — " + lettres[idx].mot
                : ex.consigne;
        }
        return `<div class="submission-group">
            <h3 class="submission-group-title">${typeIcon} ${titreEx}</h3>
            <div class="submissions-grid">
                ${submissions.map(([sid, s]) => {
                    const studentName = extractStudentName(s.studentId, s.schoolId, s.classId);
                    const date = new Date(s.submittedAt).toLocaleDateString("fr-FR");
                    // ✅ Affichage adapté selon le type
                    const isFormeType = ex?.type === "forme";
                    // Pour les formes avec tatweel (ـخ, ـبـ etc.), on wrap avec une lettre
                    // neutre invisible pour que le moteur arabe rende la connexion correctement
                    const formeVal = s.selectedForme || s.answer || "؟";
                    const hasLeadingTatweel = formeVal.startsWith("\u0640"); // ـ
                    const hasTrailingTatweel = formeVal.endsWith("\u0640");
                    const ctxBefore = hasLeadingTatweel  ? `<span style="opacity:0;font-size:48px;font-family:Tajawal,Arial">ب</span>` : "";
                    const ctxAfter  = hasTrailingTatweel ? `<span style="opacity:0;font-size:48px;font-family:Tajawal,Arial">ب</span>` : "";
                    const contenu = isFormeType
                        ? `<div style="text-align:center;padding:12px 0">
                            <div style="font-size:48px;font-family:Tajawal,Arial;font-weight:900;color:#e74c3c;direction:rtl;display:inline-flex;align-items:center;gap:0">${ctxAfter}${formeVal}${ctxBefore}</div>
                            <div style="font-size:13px;color:#888;margin-top:4px">${s.correct ? "✅ صحيح" : "❌ خطأ"}</div>
                           </div>`
                        : `<img src="${s.imageData}" class="submission-img" onclick="viewSubmission('${sid}')" alt="Dessin" style="width:100%;border-radius:8px;cursor:pointer">`;
                    return `<div class="submission-card ${s.seen ? "" : "unseen"}">
                        <div class="submission-student">👦 ${studentName}</div>
                        <div class="submission-date">📅 ${date}</div>
                        ${contenu}
                        <div style="display:flex;gap:8px;margin-top:8px">
                            <button onclick="markSeen('${sid}')" class="btn-sm-add" style="flex:1;background:#27ae60">✅ Vu</button>
                            <button onclick="deleteSubmission('${sid}')" class="btn-delete" style="flex:1">🗑️</button>
                        </div>
                    </div>`;
                }).join("")}
            </div>
        </div>`;
    }).join("");

    // Mark all as seen after viewing
    for (const [id, s] of mine) {
        if (!s.seen) await setDoc(doc(db, "soumissions", id), { ...s, seen: true });
    }
}

window.viewSubmission = id => {
    const img = document.querySelector(`[onclick="viewSubmission('${id}')"]`);
    if (img) window.open(img.src, "_blank");
};

window.markSeen = async id => {
    const snap = await getDoc(doc(db, "soumissions", id));
    if (snap.exists()) await setDoc(doc(db, "soumissions", id), { ...snap.data(), seen: true });
    await loadSubmissions();
};

window.deleteSubmission = async id => {
    if (!confirm("Supprimer ce travail ?")) return;
    await deleteDoc(doc(db, "soumissions", id));
    await loadSubmissions();
};

// ====== STUDENT SIDE - LOAD EXERCISES ======
async function loadStudentExercises() {
    const exs = await getExercises();
    const subs = await getSubmissions();
    const myExercises = Object.entries(exs).filter(([, e]) =>
        e.active &&
        e.schoolId === currentSchoolId &&
        e.classId === currentClassId &&
        (e.target === "all" || e.target === currentUser)
    );

    // Badge notification
    const mySubmittedIds = Object.values(subs).filter(s => s.studentId === currentUser).map(s => s.exerciceId);
    const pending = myExercises.filter(([id]) => !mySubmittedIds.includes(id));
    const badge = document.getElementById("exercise-badge");
    if (badge) { badge.textContent = pending.length; badge.classList.toggle("hidden", pending.length === 0); }

    const el = document.getElementById("exercises-list");
    if (!el) return;

    if (myExercises.length === 0) {
        el.innerHTML = `<div style="text-align:center;padding:60px 20px;color:#777"><div style="font-size:60px">📋</div><p style="margin-top:15px;font-size:18px">${bi("لا توجد تمارين حالياً","noExercises")}</p><p style="font-size:14px">${bi("سيظهر هنا تمارين الأستاذ","noExercisesSub")}</p></div>`;
        return;
    }

    // Cache exercises for safe onclick access
    myExercises.forEach(([id, ex]) => { window._exercisesCache[id] = ex; });

    el.innerHTML = myExercises.sort((a,b) => b[1].createdAt.localeCompare(a[1].createdAt)).map(([id, ex]) => {
        const done = mySubmittedIds.includes(id);
        // For forme type, resolve letter from index
        let displayConsigne = ex.consigne;
        if (ex.type === "forme") {
            const idx = parseInt(ex.consigne);
            displayConsigne = (!isNaN(idx) && idx >= 0 && idx < lettres.length) 
                ? lettres[idx].l 
                : ex.consigne;
        }
        const typeIcon = ex.type==="letter"?"🔤":ex.type==="word"?"📝":ex.type==="forme"?"🔀":"✏️";
        const typeLabel = ex.type==="letter"?bi("اكتب الحرف","typeLetter"):ex.type==="word"?bi("اكتب الكلمة","typeWord"):ex.type==="forme"?bi("الأشكال","typeForme"):bi("التعليمة","typeInstruction");
        const deadline = ex.deadline ? `<span class="ex-meta-item">📅 ${new Date(ex.deadline).toLocaleDateString("fr-FR")}</span>` : "";
        // Encode type and consigne safely in data attributes
        const safeConsigne = encodeURIComponent(ex.consigne);
        return `<div class="student-exercise-card ${done ? "done" : "pending"}">
            <div class="student-ex-header">
                <span class="ex-type-badge">${typeIcon} ${typeLabel}</span>
                <span class="${done ? "badge-active" : "badge-pending"}">${done ? "✅ "+bi("أرسلت","statusSent") : "⏳ "+bi("ينتظر","statusPending")}</span>
            </div>
            <div class="student-ex-consigne">${
                ex.type === "forme" 
                    ? (() => { const idx=parseInt(ex.consigne); return (!isNaN(idx)&&idx>=0&&idx<lettres.length)?lettres[idx].l:ex.consigne; })()
                    : ex.consigne
            }</div>
            ${deadline}
            ${!done 
                ? `<button 
                    data-exid="${id}" 
                    data-type="${ex.type}" 
                    data-consigne="${safeConsigne}"
                    onclick="startExFromBtn(this)" 
                    class="btn-start-ex">✏️ ${bi("ابدأ التمرين","btnStartExercise")}</button>` 
                : `<p style="color:var(--green);font-weight:700;text-align:center;margin-top:10px">✅ ${bi("تم الإرسال للأستاذ","sentToTeacher")}</p>`
            }
        </div>`;
    }).join("");
}

// ====== OPEN EXERCISE CANVAS ======
// Cache exercises for safe access
window._exercisesCache = {};

window.startExById = (id) => {
    const ex = window._exercisesCache[id];
    if (!ex) {
        loadStudentExercises().then(() => {
            const ex2 = window._exercisesCache[id];
            if (ex2) window.openExerciseCanvas(id, ex2.consigne, ex2.type);
        });
        return;
    }
    window.openExerciseCanvas(id, ex.consigne, ex.type);
};

// New: read from data attributes - more reliable than cache
window.startExFromBtn = (btn) => {
    const exId = btn.dataset.exid;
    const type = btn.dataset.type;
    const rawConsigne = btn.dataset.consigne || "";
    let consigne = "";
    try { consigne = decodeURIComponent(rawConsigne); } 
    catch(e) { consigne = rawConsigne; }
    
    if (!exId || !type) {
        alert("Erreur: données manquantes. exId=" + exId + " type=" + type);
        return;
    }
    
    if (type === "forme") {
        // For forme type, directly call openFormeExercise
        window.openFormeExercise(exId, consigne);
        return;
    }
    
    window.openExerciseCanvas(exId, consigne, type);
};

window.openExerciseCanvas = (exId, consigne, type) => {
    // Handle forme type separately
    if (type === "forme") {
        window.openFormeExercise(exId, consigne);
        return;
    }

    currentExerciseId = exId;
    window.exColor = '#FF6B6B';
    window.exBrushSize = 8;
    window.exEraserMode = false;
    // Reset eraser button if exists
    const oldBtn = document.getElementById("ex-eraser-btn");
    if (oldBtn) { oldBtn.style.background="#f0f0f0"; oldBtn.style.borderColor="#ddd"; oldBtn.style.color="#333"; oldBtn.innerHTML="🗑️ ممحاة"; }

    // Create modal overlay
    const existing = document.getElementById("exercise-modal");
    if (existing) existing.remove();

    const modal = document.createElement("div");
    modal.id = "exercise-modal";
    modal.className = "exercise-modal";
    modal.innerHTML = `
        <div class="exercise-modal-content">
            <div class="exercise-modal-header">
                <h3>${consigne} ✏️</h3>
                <button onclick="closeExModal()" class="btn-close-modal">✕</button>
            </div>
            <!-- Toolbar couleurs -->
            <div style="display:flex;align-items:center;gap:8px;justify-content:center;margin-bottom:10px;flex-wrap:wrap">
                <input type="color" value="#FF6B6B" onchange="window.exColor=this.value;window.exEraserMode=false" style="width:32px;height:32px;border:none;border-radius:6px;cursor:pointer;padding:0">
                <div style="width:26px;height:26px;border-radius:50%;background:#FF6B6B;cursor:pointer;border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.25)" onclick="window.exColor='#FF6B6B';window.exEraserMode=false;document.querySelectorAll('.ex-color-dot').forEach(d=>d.style.border='2px solid white');this.style.border='3px solid #333'"></div>
                <div style="width:26px;height:26px;border-radius:50%;background:#1a56a0;cursor:pointer;border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.25)" onclick="window.exColor='#1a56a0';window.exEraserMode=false;document.querySelectorAll('.ex-color-dot').forEach(d=>d.style.border='2px solid white');this.style.border='3px solid #333'"></div>
                <div style="width:26px;height:26px;border-radius:50%;background:#27ae60;cursor:pointer;border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.25)" onclick="window.exColor='#27ae60';window.exEraserMode=false;document.querySelectorAll('.ex-color-dot').forEach(d=>d.style.border='2px solid white');this.style.border='3px solid #333'"></div>
                <div style="width:26px;height:26px;border-radius:50%;background:#000;cursor:pointer;border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.25)" onclick="window.exColor='#000000';window.exEraserMode=false;document.querySelectorAll('.ex-color-dot').forEach(d=>d.style.border='2px solid white');this.style.border='3px solid #333'"></div>
                <span style="font-size:12px;color:#888">|</span>
                <input type="range" min="2" max="25" value="8" oninput="window.exBrushSize=parseInt(this.value)" style="width:60px;accent-color:#FF6B6B">
                <button id="ex-eraser-btn" onclick="toggleExEraser(this)" style="padding:4px 12px;border:2px solid #ddd;border-radius:8px;font-size:14px;cursor:pointer;background:#f0f0f0;font-weight:700;color:#333">🗑️ ممحاة</button>
            </div>
            <div style="position:relative;width:300px;height:300px;margin:0 auto">
                <div id="ex-guide" style="position:absolute;width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:180px;font-family:Tajawal,Arial;font-weight:900;color:rgba(0,0,0,0.06);pointer-events:none;user-select:none;z-index:0">${type==="letter"?consigne:""}</div>
                <canvas id="exercise-canvas" width="300" height="300" style="position:relative;z-index:1;border:2px dashed #ddd;border-radius:15px;cursor:crosshair;touch-action:none;display:block"></canvas>
            </div>
            <!-- ✅ BOUTON PRONONCIATION exercice écriture -->
            <div style="text-align:center;margin:8px 0">
                <button 
                    data-word="${encodeURIComponent(consigne)}"
                    onclick="speakArabic(decodeURIComponent(this.dataset.word))"
                    style="background:var(--primary);color:white;border:none;border-radius:50px;padding:8px 22px;font-size:18px;cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,0.15)">🔊 استمع</button>
            </div>
            <div class="exercise-canvas-controls">
                <button onclick="clearExCanvas()" class="btn-trace">🗑️ امسح</button>
                <button onclick="submitExercise('${exId}')" class="btn-done" style="flex:2">📤 أرسل للأستاذ</button>
                <button onclick="downloadExCanvas()" class="btn-audio">💾 حفظ</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    // Setup canvas AFTER modal is in DOM
    requestAnimationFrame(() => {
        setupEnhancedCanvas("exercise-canvas");
    });
};

let currentExerciseId = null;
let exDrawing = false, exLastX = 0, exLastY = 0;
window.exColor = '#FF6B6B';
window.exBrushSize = 8;
window.exEraserMode = false;

function setupExCanvas() {
    const canvas = document.getElementById("exercise-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.strokeStyle = "#FF6B6B"; ctx.lineWidth = 8; ctx.lineCap = "round"; ctx.lineJoin = "round";

    const getPos = e => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX-r.left)*(canvas.width/r.width), y: (e.clientY-r.top)*(canvas.height/r.height) }; };
    canvas.addEventListener("mousedown", e => { exDrawing=true; const p=getPos(e); exLastX=p.x; exLastY=p.y; });
    canvas.addEventListener("mousemove", e => { if(!exDrawing)return; const p=getPos(e); ctx.strokeStyle="#FF6B6B";ctx.lineWidth=8;ctx.lineCap="round"; ctx.beginPath();ctx.moveTo(exLastX,exLastY);ctx.lineTo(p.x,p.y);ctx.stroke();exLastX=p.x;exLastY=p.y; });
    canvas.addEventListener("mouseup", ()=>exDrawing=false);
    canvas.addEventListener("mouseleave", ()=>exDrawing=false);
    canvas.addEventListener("touchstart", e=>{e.preventDefault();exDrawing=true;const p=getPos(e.touches[0]);exLastX=p.x;exLastY=p.y;},{passive:false});
    canvas.addEventListener("touchmove", e=>{e.preventDefault();if(!exDrawing)return;const p=getPos(e.touches[0]);ctx.strokeStyle="#FF6B6B";ctx.lineWidth=8;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(exLastX,exLastY);ctx.lineTo(p.x,p.y);ctx.stroke();exLastX=p.x;exLastY=p.y;},{passive:false});
    canvas.addEventListener("touchend", ()=>exDrawing=false);
}

window.toggleExEraser = (btn) => {
    window.exEraserMode = !window.exEraserMode;
    if (window.exEraserMode) {
        // Eraser is ON - show that user can switch back to drawing
        btn.style.background = "#ffe0e0";
        btn.style.borderColor = "#e74c3c";
        btn.style.color = "#e74c3c";
        btn.innerHTML = "🗑️ ممحاة ✓";
    } else {
        // Eraser is OFF - normal drawing mode
        btn.style.background = "#f0f0f0";
        btn.style.borderColor = "#ddd";
        btn.style.color = "#333";
        btn.innerHTML = "🗑️ ممحاة";
    }
};

window.clearExCanvas = () => { const c=document.getElementById("exercise-canvas"); if(c) c.getContext("2d").clearRect(0,0,c.width,c.height); };

window.downloadExCanvas = () => {
    const c = document.getElementById("exercise-canvas");
    if (!c) return;
    const a = document.createElement("a"); a.download = "exercice.png"; a.href = c.toDataURL(); a.click();
};

window.submitExercise = async exId => {
    const c = document.getElementById("exercise-canvas");
    if (!c) return;
    const imageData = c.toDataURL("image/png");
    if (imageData === "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==") {
        alert("الرسم فارغ! ارسم أولاً ثم أرسل."); return;
    }
    const subId = "sub_" + Date.now();
    await saveSubmission(subId, {
        exerciceId: exId,
        studentId: currentUser,
        schoolId: currentSchoolId,
        classId: currentClassId,
        imageData,
        submittedAt: new Date().toISOString(),
        seen: false
    });
    alert("✅ تم الإرسال للأستاذ!");
    gameEvent("exercise");
    closeExModal();
    await loadStudentExercises();
};

window.closeExModal = () => { const m=document.getElementById("exercise-modal"); if(m) m.remove(); };

// ====== PATCH switchTab to load exercises ======
// ✅ PATCH SWITCHTAB UNIFIÉ - toutes fonctions
const _origSwitchTab = window.switchTab;
window.switchTab = (name, btn) => {
    _origSwitchTab(name, btn);
    if (name === "exercises") loadStudentExercises();
    if (name === "vocab") loadVocab();
    if (name === "harakat") initHarakat(); else { hkSeriesStop(); hkMicReset(); } // on coupe tout si on quitte l'onglet
    gameMark("tab:" + name);
    if (name === "learn") { buildMenu(); updateProgress(); }
    if (name === "quran") { loadQuranProgress().then(() => showQuranHome()); }
    if (name === "games") gamesHome(); else gamesStop();
    if (name === "words") wordsHome(); else wordsStop();
    // FIX: reset quiz view when switching to ikhtebar tab
    if (name === "ikhtebar") {
        const intro = document.getElementById("quiz-intro");
        const game  = document.getElementById("quiz-game");
        const res   = document.getElementById("quiz-result");
        if (intro) intro.classList.remove("hidden");
        if (game)  game.classList.add("hidden");
        if (res)   res.classList.add("hidden");
    }
};

// ============================================================
//  الحركات — chaque lettre × ses positions × ses mouvements, avec prononciation
// ============================================================
// Pour chaque combinaison, l'appli cherche d'abord un enregistrement à toi :
//        sons/harakat/{sonDeLaLettre}_{mouvement}.mp3        ex : sons/harakat/ba_fatha.mp3
// et retombe sur la synthèse vocale arabe si le fichier n'existe pas encore — même principe que
// pour le Coran, les lettres et le vocabulaire. Le son ne dépend PAS de la position (début / milieu /
// fin) : il suffit donc d'UN enregistrement par lettre et par mouvement.
const HARAKAT_LIST = [
    { key:"fatha",       ar:"فتحة",      latinName:"Fatha",       mark:"\u064E",       vowel:"a",  group:"basic" },
    { key:"kasra",       ar:"كسرة",      latinName:"Kasra",       mark:"\u0650",       vowel:"i",  group:"basic" },
    { key:"damma",       ar:"ضمة",       latinName:"Damma",       mark:"\u064F",       vowel:"u",  group:"basic" },
    { key:"sukun",       ar:"سكون",      latinName:"Sukun",       mark:"\u0652",       vowel:"",   group:"basic" },
    { key:"mad_alif",    ar:"مدّ بالألف", latinName:"Madd alif",   mark:"\u064E",       vowel:"ā",  group:"madd", tail:"ا" },
    { key:"mad_waw",     ar:"مدّ بالواو", latinName:"Madd waw",    mark:"\u064F",       vowel:"ū",  group:"madd", tail:"و" },
    { key:"mad_ya",      ar:"مدّ بالياء", latinName:"Madd ya",     mark:"\u0650",       vowel:"ī",  group:"madd", tail:"ي" },
    { key:"shadda",      ar:"شدّة",      latinName:"Shadda",      mark:"\u0651\u064E", vowel:"a",  group:"advanced", doubled:true },
    { key:"tanwin_fath", ar:"تنوين فتح", latinName:"Tanwin fath", mark:"\u064B",       vowel:"an", group:"advanced", tanwin:true },
    { key:"tanwin_kasr", ar:"تنوين كسر", latinName:"Tanwin kasr", mark:"\u064D",       vowel:"in", group:"advanced", tanwin:true },
    { key:"tanwin_damm", ar:"تنوين ضم",  latinName:"Tanwin damm", mark:"\u064C",       vowel:"un", group:"advanced", tanwin:true },
];
const HARAKAT_TRANSLIT = {
    "ا":"", "ب":"b", "ت":"t", "ث":"th", "ج":"j", "ح":"ḥ", "خ":"kh", "د":"d", "ذ":"dh", "ر":"r",
    "ز":"z", "س":"s", "ش":"sh", "ص":"ṣ", "ض":"ḍ", "ط":"ṭ", "ظ":"ẓ", "ع":"ʿ", "غ":"gh", "ف":"f",
    "ق":"q", "ك":"k", "ل":"l", "م":"m", "ن":"n", "ه":"h", "و":"w", "ي":"y"
};
// Ces 6 lettres ne se lient JAMAIS à la lettre suivante : pas de forme initiale ni médiane.
const HARAKAT_NON_CONNECTORS = new Set(["ا", "د", "ذ", "ر", "ز", "و"]);
let harakatLetterIdx = 1;          // ب par défaut (l'alif est un cas particulier)
let harakatPos = "isolated";       // isolated | initial | medial | final
let harakatKey = "fatha";
let harakatPlayToken = 0;
const harakatMissingAudio = new Set(); // évite de redemander en boucle un fichier qui n'existe pas encore

function harakatBase(item) { return item.l.replace(/[\u0640\u064B-\u065F\u0670\s]/g, ""); }

// Texte affiché : lettre + mouvement, avec le trait de liaison (ـ) selon la position
// Alif + madd : آ (bā → ā), أُو (ū), إِي (ī)
const HARAKAT_ALIF_MADD = { mad_alif:"آ", mad_waw:"أُو", mad_ya:"إِي" };
function harakatBuild(base, h, pos) {
    if (base === "ا") return HARAKAT_ALIF_MADD[h.key] || ((h.key === "kasra" ? "إ" : "أ") + h.mark); // l'alif porte la hamza
    if (h.tail) {
        // Lettre + voyelle + lettre de prolongation. ا et و ne se lient jamais à la suivante :
        // pas de trait de liaison après eux ; ي se lie, donc il le garde (بِيـ).
        const core = base + h.mark + h.tail;
        const joinsNext = !HARAKAT_NON_CONNECTORS.has(h.tail);
        const before = (pos === "medial" || pos === "final") ? "\u0640" : "";
        const after  = (pos === "initial" || pos === "medial") && joinsNext ? "\u0640" : "";
        return before + core + after;
    }
    let t = base + h.mark;
    if (h.key === "tanwin_fath") t += "ا"; // ex: بًا
    if (pos === "initial") return t + "\u0640";
    if (pos === "medial")  return "\u0640" + t + "\u0640";
    if (pos === "final")   return "\u0640" + t;
    return t;
}
// Texte donné à la synthèse vocale : une consonne seule avec soukoun/chadda est imprononçable,
// on l'appuie donc sur une voyelle (méthode classique : أَبْ = "ab", أَبَّ = "abba")
function harakatSpoken(base, h) {
    if (base === "ا") return harakatBuild(base, h, "isolated");
    if (h.tail) return base + h.mark + h.tail;
    if (h.key === "sukun")  return "أَ" + base + "\u0652";
    if (h.key === "shadda") return "أَ" + base + "\u0651\u064E";
    if (h.key === "tanwin_fath") return base + "\u064B" + "ا";
    return base + h.mark;
}
function harakatDoubleCons(c) { return c.length > 1 ? c[0] + c : c + c; }
function harakatLatin(base, h) {
    if (base === "ا") return h.tail ? h.vowel : h.key === "kasra" ? "i" : h.key === "damma" ? "u" : "a";
    const c = HARAKAT_TRANSLIT[base] ?? "";
    if (h.key === "sukun") return "a" + c;
    if (h.doubled) return harakatDoubleCons(c) + h.vowel;
    return c + h.vowel;
}
function harakatAvailablePositions(base) {
    if (base === "ا") return ["isolated"];
    if (HARAKAT_NON_CONNECTORS.has(base)) return ["isolated", "final"];
    return ["isolated", "initial", "medial", "final"];
}

let hkMasteredSet = new Set();
function initHarakat() {
    hkMicReset();
    if (currentUser) getStudentData(currentUser).then(d => {
        hkMasteredSet = new Set(Object.entries(d?.harakat?.r || {}).filter(([, v]) => v[2] === 1).map(([id]) => id));
        if (!document.getElementById("tab-harakat")?.classList.contains("hidden")) renderHarakatBody();
    }).catch(() => {});
    // On repart toujours de la même façon : ب, fatha, forme isolée (et sans son à l'ouverture)
    harakatLetterIdx = 1;
    harakatKey = "fatha";
    harakatPos = "isolated";
    if (!lettres[harakatLetterIdx]) harakatLetterIdx = 0;
    hkSeriesStop();
    hkSeries.letters = "current";
    // Option premium : on vérifie une seule fois à l'ouverture, puis on redessine le bloc
    hkSeriesAllowed = null;
    hasFeature("syllableSeries").then(ok => { hkSeriesAllowed = ok; renderHarakatSeries(); })
                                .catch(() => { hkSeriesAllowed = false; renderHarakatSeries(); });
    renderHarakatStrip();
    renderHarakatBody();
}

function renderHarakatStrip() {
    const strip = document.getElementById("harakat-letter-strip");
    if (!strip) return;
    strip.innerHTML = lettres.map((it, i) =>
        `<button class="harakat-letter-chip ${i === harakatLetterIdx ? "active" : ""}" onclick="harakatSelectLetter(${i})">${harakatBase(it)}</button>`
    ).join("");
    // Recentre la lettre choisie dans la bande défilante (ignoré sans erreur si le navigateur ne sait pas)
    const activeChip = strip.querySelector(".active");
    if (activeChip && typeof activeChip.scrollIntoView === "function") activeChip.scrollIntoView({ inline: "center", block: "nearest" });
}

function renderHarakatBody() {
    const item = lettres[harakatLetterIdx];
    const base = harakatBase(item);
    const positions = harakatAvailablePositions(base);
    if (!positions.includes(harakatPos)) harakatPos = "isolated";
    const tanwinAllowed = harakatPos === "isolated" || harakatPos === "final";
    const list = base === "ا" ? HARAKAT_LIST.filter(h => ["fatha", "kasra", "damma"].includes(h.key) || h.tail) : HARAKAT_LIST;
    const current = list.find(h => h.key === harakatKey);
    if (!current || (current.tanwin && !tanwinAllowed)) harakatKey = "fatha";
    const h = HARAKAT_LIST.find(x => x.key === harakatKey);

    // L'enregistrement de l'élève ne vaut que pour la syllabe affichée : on l'efface si elle change
    if (hkMic.forKey !== `${harakatLetterIdx}|${harakatKey}`) hkMicReset();
    renderHarakatMic();

    // Aperçu en grand
    document.getElementById("harakat-big").textContent = harakatBuild(base, h, harakatPos);
    document.getElementById("harakat-latin").innerHTML = `${harakatLatin(base, h)}<small>${h.ar} · ${h.latinName}</small>`;

    // Positions (début / milieu / fin ...)
    const posLabel = {
        isolated: bi("منفصلة", "posIsolated"), initial: bi("أول الكلمة", "posInitial"),
        medial:   bi("وسط الكلمة", "posMedial"), final:  bi("آخر الكلمة", "posFinal")
    };
    document.getElementById("harakat-positions").innerHTML = positions.length > 1
        ? positions.map(p => `<button class="harakat-pos-btn ${p === harakatPos ? "active" : ""}" onclick="harakatSelectPos('${p}')">${posLabel[p]}</button>`).join("")
        : "";

    // Cases : 4 mouvements de base, puis les حروف المدّ (بَا بُو بِي), puis les avancés (chadda, tanwin)
    const tileHtml = t => {
        const disabled = t.tanwin && !tanwinAllowed;
        const star = hkMasteredSet.has(`${harakatLetterIdx}_${t.key}`) ? `<span class="hk-tile-star" title="${bi("متقن", "hkMastered")}">⭐</span>` : "";
        return `<div class="harakat-tile ${t.key === harakatKey ? "selected" : ""} ${disabled ? "disabled" : ""}" ${disabled ? "" : `onclick="harakatPlay('${t.key}')"`}>${star}
            <div class="harakat-tile-text">${harakatBuild(base, t, harakatPos)}</div>
            <div class="harakat-tile-latin">${harakatLatin(base, t)}</div>
            <div class="harakat-tile-name">${t.ar}</div>
        </div>`;
    };
    const group = (title, arr) => arr.length
        ? `<div class="harakat-group-title">${title}</div><div class="harakat-grid">${arr.map(tileHtml).join("")}</div>` : "";
    document.getElementById("harakat-tiles").innerHTML =
        group(bi("الحركات", "harakatBasic"), list.filter(t => t.group === "basic")) +
        group(bi("حروف المدّ", "harakatMadd"), list.filter(t => t.group === "madd")) +
        group(bi("متقدّم: الشدّة والتنوين", "harakatAdvanced"), list.filter(t => t.group === "advanced"));

    // Petites explications adaptées à la lettre choisie
    let note = bi("اضغط على أي مربّع لتسمع نطقه", "harakatHint");
    if (base === "ا") note += "<br>" + bi("الألف حرف مدّ؛ نتدرّب عليه مع الهمزة", "harakatAlifNote");
    else if (HARAKAT_NON_CONNECTORS.has(base)) note += "<br>" + bi("هذا الحرف لا يتّصل بما بعده، فله شكلان فقط", "harakatNonConnector");
    if (h.tail) note += "<br>" + bi("الألف والواو والياء تمدّ الصوت: بَا أطول من بَ", "harakatMaddNote");
    if (base !== "ا" && !tanwinAllowed) note += "<br>" + bi("التنوين يكون في آخر الكلمة فقط", "harakatTanwinNote");
    document.getElementById("harakat-note").innerHTML = note;
    if (!hkSeries.playing && !hkSeries.paused) renderHarakatSeries();
}

window.harakatSelectLetter = (i) => {
    harakatLetterIdx = i;
    renderHarakatStrip();
    renderHarakatBody(); // corrige au besoin le mouvement (ex. l'alif n'a pas de soukoun)
    // On fait entendre la lettre AVEC le mouvement choisi (ex. بَ → تَ), et non plus le nom de la lettre
    window.harakatPlay(harakatKey);
};

window.harakatSelectPos = (pos) => { harakatPos = pos; renderHarakatBody(); };

window.harakatPlay = async (key) => {
    const h = HARAKAT_LIST.find(x => x.key === key);
    if (!h) return;
    if (hkSeries.playing || hkSeries.paused) hkSeriesStop(); // un appui manuel interrompt la série
    hkStopChain();
    gameEvent("listen");
    gameMark("hk");
    harakatKey = key;
    renderHarakatBody();
    const item = lettres[harakatLetterIdx];
    const base = harakatBase(item);
    const token = ++harakatPlayToken; // si l'élève retape vite, seul le DERNIER appui doit parler
    stopCurrentQuranAudio();
    const soundBase = (item.son || "").split("/").pop().replace(/\.mp3$/i, "");
    const path = `sons/harakat/${soundBase}_${key}.mp3`;
    if (!harakatMissingAudio.has(path)) {
        const ok = await window.playNormalizedAudio(path);
        if (ok) return;
        harakatMissingAudio.add(path);
    }
    if (token === harakatPlayToken) trySpeechSynthesis(harakatSpoken(base, h));
};


// ============================================================
//  📊 HARAKAT : MAÎTRISE ET STATISTIQUES
//  data.harakat.r = { "<indexLettre>_<clé>": [réussites, erreurs, dernierRésultat(1|0)] }
//  Une syllabe est « maîtrisée » quand la dernière réponse au quiz était juste.
// ============================================================
const HK_CATS = {
    short:  { keys: ["fatha", "damma", "kasra"],                   i18n: "hkCatShort",  ar: "القصيرة" },
    sukun:  { keys: ["sukun"],                                     i18n: "hkCatSukun",  ar: "السكون" },
    madd:   { keys: ["mad_alif", "mad_waw", "mad_ya"],             i18n: "hkCatMadd",   ar: "المدّ" },
    shadda: { keys: ["shadda"],                                    i18n: "hkCatShadda", ar: "الشدّة" },
    tanwin: { keys: ["tanwin_fath", "tanwin_damm", "tanwin_kasr"], i18n: "hkCatTanwin", ar: "التنوين" },
};
const HK_ALIF_KEYS = ["fatha", "kasra", "damma", "mad_alif", "mad_waw", "mad_ya"];
const hkCatOf = key => Object.keys(HK_CATS).find(c => HK_CATS[c].keys.includes(key));
// Toutes les syllabes existantes (303) : l'alif n'a ni soukoun, ni chadda, ni tanwin
function hkAllSyllables(keysFilter) {
    const out = [];
    lettres.forEach((_, i) => Object.values(HK_CATS).flatMap(c => c.keys).forEach(k => {
        if (i === 0 && !HK_ALIF_KEYS.includes(k)) return;
        if (keysFilter && !keysFilter.includes(k)) return;
        out.push({ i, key: k });
    }));
    return out;
}
function harakatStats(data) {
    const r = data?.harakat?.r || {};
    const all = hkAllSyllables();
    const mastered = all.filter(s => r[`${s.i}_${s.key}`]?.[2] === 1).length;
    const cats = {};
    Object.entries(HK_CATS).forEach(([c, def]) => {
        let ok = 0, ko = 0;
        Object.entries(r).forEach(([id, v]) => { if (def.keys.includes(id.split("_").slice(1).join("_"))) { ok += v[0] || 0; ko += v[1] || 0; } });
        cats[c] = { ok, ko, acc: ok + ko > 0 ? Math.round(ok / (ok + ko) * 100) : null };
    });
    // Point faible : la catégorie la moins réussie (au moins 3 réponses, moins de 70 %)
    const weak = Object.entries(cats).filter(([, v]) => v.ok + v.ko >= 3 && v.acc < 70).sort((a, b) => a[1].acc - b[1].acc)[0]?.[0] || null;
    return { mastered, total: all.length, pct: Math.round(mastered / all.length * 100), cats, weak,
             answered: Object.values(r).reduce((a, v) => a + (v[0] || 0) + (v[1] || 0), 0) };
}
const hkCatLabel = c => c ? bi(HK_CATS[c].ar, HK_CATS[c].i18n) : "";
// Petite cellule de tableau (prof / directeur) : barre + point faible éventuel
function harakatCellHtml(data) {
    const s = harakatStats(data);
    return `<div class="progress-mini"><div class="progress-mini-bar"><div class="progress-mini-fill" style="width:${s.pct}%;background:#f5a623"></div></div><span>${s.pct}%</span></div>`
        + (s.weak ? `<div class="hk-weak-tag">⚠️ ${hkCatLabel(s.weak)}</div>` : "");
}

// ============================================================
//  🎯 QUIZ « QUELLE SYLLABE ENTENDS-TU ? »
//  L'élève entend une syllabe (voix de l'enseignant) et choisit la bonne parmi 4.
//  Les syllabes pas encore maîtrisées sortent plus souvent.
// ============================================================
const HQ_LEVEL_KEYS = {
    1: ["fatha", "damma", "kasra"],
    2: ["fatha", "damma", "kasra", "sukun", "mad_alif", "mad_waw", "mad_ya"],
    3: Object.values(HK_CATS).flatMap(c => c.keys),
};
let hqResults = []; // réponses de la partie en cours, enregistrées à la fin

function hqItem(i, key) {
    const item = lettres[i], base = harakatBase(item), h = HARAKAT_LIST.find(x => x.key === key);
    return { i, key, text: harakatBuild(base, h, "isolated"), latin: harakatLatin(base, h), spoken: harakatSpoken(base, h),
             path: `sons/harakat/${(item.son || "").split("/").pop().replace(/\.mp3$/i, "")}_${key}.mp3` };
}
function hqPlay(it) {
    stopCurrentQuranAudio();
    loadNormalizedBuffer(it.path).then(l => l ? hkPlayTrimmed(l) : trySpeechSynthesis(it.spoken));
}

window.startHarakatQuizMenu = () => {
    quizSession++; quizMode = "harakat";
    document.getElementById("quiz-intro").classList.add("hidden");
    document.getElementById("quiz-result").classList.add("hidden");
    document.getElementById("quiz-game").classList.remove("hidden");
    document.getElementById("quiz-q-count").textContent = "";
    document.getElementById("quiz-correct-count").textContent = "✓ 0";
    document.getElementById("quiz-wrong-count").textContent = "✗ 0";
    renderQuizModeBar();
    document.getElementById("quiz-question").innerHTML = `<div class="hq-level-title">🔊 ${bi("ما هذا المقطع؟", "hqTitle")}<br><small>${bi("اختر مستواك", "hqLevel")}</small></div>`;
    document.getElementById("quiz-choices").innerHTML = [1, 2, 3].map(n =>
        `<button class="hq-level-btn hq-level-${n}" onclick="startHarakatQuiz(${n})">${"⭐".repeat(n)}<span>${bi(["", "بَ بُ بِ", "+ بْ بَا بُو بِي", "+ بَّ بً بٌ بٍ"][n], "hqLevel" + n)}</span></button>`).join("");
};

window.startHarakatQuiz = async (level) => {
    const keys = HQ_LEVEL_KEYS[level];
    const data = await getStudentData(currentUser);
    const r = data?.harakat?.r || {};
    // Tirage pondéré : une syllabe non maîtrisée a 4 fois plus de chances de sortir
    const pool = hkAllSyllables(keys).map(s => ({ ...s, w: r[`${s.i}_${s.key}`]?.[2] === 1 ? 1 : 4 }));
    const picked = [];
    while (picked.length < 10 && pool.length) {
        let x = Math.random() * pool.reduce((a, s) => a + s.w, 0), k = 0;
        while ((x -= pool[k].w) > 0) k++;
        picked.push(pool.splice(k, 1)[0]);
    }
    quizQuestions = picked.map(s => {
        const target = hqItem(s.i, s.key);
        const choices = [target];
        // 2 pièges avec la MÊME lettre (on teste la voyelle), 1 avec la MÊME voyelle (on teste la lettre)
        const sameLetter = keys.filter(k => k !== s.key && (s.i !== 0 || HK_ALIF_KEYS.includes(k))).sort(() => Math.random() - .5);
        sameLetter.slice(0, 2).forEach(k => choices.push(hqItem(s.i, k)));
        const others = lettres.map((_, i) => i).filter(i => i !== s.i && (i !== 0 || HK_ALIF_KEYS.includes(s.key))).sort(() => Math.random() - .5);
        for (const i of others) { if (choices.length >= 4) break; choices.push(hqItem(i, s.key)); }
        const uniq = [...new Map(choices.map(c => [c.text, c])).values()];
        return { target, choices: uniq.sort(() => Math.random() - .5) };
    });
    quizSession++; quizMode = "harakat"; quizCurrent = 0; quizCorrect = 0; quizWrong = 0; hqResults = [];
    hqShowQuestion();
};

function hqShowQuestion() {
    if (quizCurrent >= quizQuestions.length) { showQuizResult(); return; }
    const q = quizQuestions[quizCurrent];
    document.getElementById("quiz-q-count").textContent = (quizCurrent + 1) + "/" + quizQuestions.length;
    document.getElementById("quiz-correct-count").textContent = "✓ " + quizCorrect;
    document.getElementById("quiz-wrong-count").textContent = "✗ " + quizWrong;
    document.getElementById("quiz-question").innerHTML =
        `<button class="hq-listen" onclick="hqReplay()">🔊<span>${bi("أعد الاستماع", "hqListen")}</span></button>`;
    document.getElementById("quiz-choices").innerHTML = q.choices.map((c, n) =>
        `<button class="choice-btn hq-choice" data-n="${n}" onclick="hqAnswer(${n})">${c.text}</button>`).join("");
    const ss = quizSession; setTimeout(() => { if (ss === quizSession) hqPlay(q.target); }, 250);
}
window.hqReplay = () => hqPlay(quizQuestions[quizCurrent].target);
window.hqAnswer = (n) => {
    const q = quizQuestions[quizCurrent], chosen = q.choices[n];
    const ok = chosen.text === q.target.text;
    document.querySelectorAll(".hq-choice").forEach(b => {
        b.onclick = null; b.disabled = true;
        if (q.choices[+b.dataset.n].text === q.target.text) b.classList.add("correct");
    });
    if (ok) { quizCorrect++; gameEvent("quizRight"); }
    else { quizWrong++; document.querySelector(`.hq-choice[data-n="${n}"]`).classList.add("wrong"); hqPlay(q.target); }
    hqResults.push({ id: `${q.target.i}_${q.target.key}`, ok });
    quizCurrent++;
    const ss = quizSession; setTimeout(() => { if (ss === quizSession) hqShowQuestion(); }, ok ? 900 : 1700); // en cas d'erreur, on laisse le temps de réentendre la bonne réponse
};
// Ajoute les réponses de la partie à la fiche de l'élève
function hqMergeResults(data) {
    data.harakat = data.harakat || {};
    const r = data.harakat.r = data.harakat.r || {};
    hqResults.forEach(({ id, ok }) => {
        const v = r[id] || [0, 0, 0];
        r[id] = [v[0] + (ok ? 1 : 0), v[1] + (ok ? 0 : 1), ok ? 1 : 0];
    });
    hqResults = [];
}

// ============================================================
//  🎮 HOUROUF AVENTURE — le côté jeu de l'application
//  ⭐ des étoiles pour chaque effort · 🐣 un compagnon qui grandit avec les niveaux
//  🔥 une série de jours (objectif quotidien) · 🎯 un défi du jour · 🏅 des badges à collectionner
//  Tout est enregistré dans data.game de l'élève.
// ============================================================
Object.assign(DYNAMIC_I18N, {
    gLevel:        { fr:"Niveau", nl:"Niveau", en:"Level", es:"Nivel" },
    gGoal:         { fr:"Objectif du jour", nl:"Doel van vandaag", en:"Today's goal", es:"Objetivo del día" },
    gChallenge:    { fr:"Défi du jour", nl:"Uitdaging van de dag", en:"Daily challenge", es:"Reto del día" },
    gBadges:       { fr:"Mes badges", nl:"Mijn badges", en:"My badges", es:"Mis insignias" },
    gStreak:       { fr:"jours de suite", nl:"dagen op rij", en:"days in a row", es:"días seguidos" },
    gSuper:        { fr:"Super !", nl:"Super!", en:"Great!", es:"¡Genial!" },
    gLevelUp:      { fr:"Nouveau niveau ! Ton compagnon a grandi", nl:"Nieuw niveau! Je maatje is gegroeid", en:"New level! Your buddy has grown", es:"¡Nuevo nivel! Tu compañero ha crecido" },
    gNewBadge:     { fr:"Nouveau badge !", nl:"Nieuwe badge!", en:"New badge!", es:"¡Nueva insignia!" },
    gGoalDone:     { fr:"Objectif du jour atteint !", nl:"Doel van vandaag bereikt!", en:"Today's goal reached!", es:"¡Objetivo del día conseguido!" },
    gChallengeDone:{ fr:"Défi du jour réussi ! +25 ⭐", nl:"Uitdaging gelukt! +25 ⭐", en:"Challenge done! +25 ⭐", es:"¡Reto conseguido! +25 ⭐" },
    gLocked:       { fr:"À débloquer", nl:"Nog te verdienen", en:"To unlock", es:"Por desbloquear" },
    gHowTo:        { fr:"Comment gagner des étoiles ⭐", nl:"Hoe verdien je sterren ⭐", en:"How to earn stars ⭐", es:"Cómo ganar estrellas ⭐" },
    gDemoBack:     { fr:"Retour à la démo directeur", nl:"Terug naar de directeur-demo", en:"Back to director demo", es:"Volver a la demo del director" },
});

const GAME_GOAL = 30;                       // ⭐ à gagner chaque jour pour garder sa série 🔥
const GAME_LV = [0, 50, 150, 300, 500, 800, 1200, 1700, 2300, 3000];
const GAME_MASCOT = ["🥚", "🐣", "🐥", "🐤", "🦉", "🦉", "🦅", "🦚", "🕊️", "🦄"];
// 🐾 L'élève choisit son compagnon : chaque famille a 10 étapes, une par niveau
const GAME_PETS = {
    bird:   { ar:"العصفور", tr:{ fr:"L'oiseau", nl:"De vogel", en:"The bird", es:"El pájaro" }, s: GAME_MASCOT },
    lion:   { ar:"الأسد", tr:{ fr:"Le lion", nl:"De leeuw", en:"The lion", es:"El león" }, s: ["🧶", "🐾", "🐱", "😺", "😸", "🐈", "🐆", "🐅", "🐯", "🦁"] },
    dragon: { ar:"التنّين", tr:{ fr:"Le dragon", nl:"De draak", en:"The dragon", es:"El dragón" }, s: ["🥚", "🦎", "🐢", "🐊", "🦕", "🦖", "🐍", "🐲", "🐉", "🐉"] },
    sea:    { ar:"البحر", tr:{ fr:"La mer", nl:"De zee", en:"The sea", es:"El mar" }, s: ["🫧", "🐟", "🐠", "🐡", "🦀", "🐙", "🦭", "🐬", "🦈", "🐳"] },
    garden: { ar:"الحديقة", tr:{ fr:"Le jardin", nl:"De tuin", en:"The garden", es:"El jardín" }, s: ["🌰", "🌱", "🌿", "☘️", "🪴", "🌷", "🌻", "🌳", "🌴", "🌸"] },
};
const petStages = g => (GAME_PETS[g?.pet] || GAME_PETS.bird).s;
const gameMascotAt = (i, g = _game) => petStages(g)[Math.max(0, Math.min(9, i))];
// Petit utilitaire : texte arabe + traduction dans la langue de l'école ({fr, nl, en, es})
const gTr = (ar, tr) => currentUILang && tr && tr[currentUILang] ? `${ar} / ${tr[currentUILang]}` : ar;
const gOnly = tr => (tr && (tr[currentUILang] || tr.fr)) || "";
const GAME_TITLES = [
    ["مبتدئ",     { fr:"Débutant",      nl:"Beginner",        en:"Beginner",     es:"Principiante" }],
    ["مستكشف",    { fr:"Explorateur",   nl:"Ontdekker",       en:"Explorer",     es:"Explorador" }],
    ["قارئ صغير", { fr:"Petit lecteur", nl:"Kleine lezer",    en:"Little reader",es:"Pequeño lector" }],
    ["قارئ",      { fr:"Lecteur",       nl:"Lezer",           en:"Reader",       es:"Lector" }],
    ["نجم",       { fr:"Étoile",        nl:"Ster",            en:"Star",         es:"Estrella" }],
    ["بطل",       { fr:"Champion",      nl:"Kampioen",        en:"Champion",     es:"Campeón" }],
    ["حكيم",      { fr:"Sage",          nl:"Wijze",           en:"Sage",         es:"Sabio" }],
    ["عالم",      { fr:"Savant",        nl:"Geleerde",        en:"Scholar",      es:"Erudito" }],
    ["أستاذ",     { fr:"Maître",        nl:"Meester",         en:"Master",       es:"Maestro" }],
    ["أسطورة",    { fr:"Légende",       nl:"Legende",         en:"Legend",       es:"Leyenda" }]];
const GAME_XP = { listen: 1, quizRight: 5, quizDone: 5, quizPerfect: 20, series: 5, compare: 3, word: 3, letter: 10, exercise: 10, challenge: 25, gameRight: 2, gameDone: 5 };
const GAME_GAMES_CAP = 60;                  // ⭐ maximum par jour avec les mini-jeux
const GAME_LISTEN_CAP = 20;                 // pas plus de 20 ⭐ par jour en écoutant (contre les clics à répétition)
const GAME_HOWTO = [
    ["🔊", "استمع إلى حرف أو مقطع",   { fr:"Écouter une lettre ou une syllabe", nl:"Een letter of lettergreep beluisteren", en:"Listen to a letter or syllable", es:"Escuchar una letra o sílaba" }, "+1"],
    ["✅", "إجابة صحيحة في اختبار",   { fr:"Bonne réponse au quiz", nl:"Goed antwoord in de quiz", en:"Correct quiz answer", es:"Respuesta correcta" }, "+5"],
    ["🏁", "أكمل اختبارًا",           { fr:"Finir un quiz", nl:"Een quiz afmaken", en:"Finish a quiz", es:"Terminar un cuestionario" }, "+5"],
    ["💯", "اختبار بدون خطأ",         { fr:"Quiz sans faute", nl:"Quiz zonder fouten", en:"Perfect quiz", es:"Cuestionario sin errores" }, "+20"],
    ["🎵", "استمع إلى سلسلة كاملة",   { fr:"Écouter une série jusqu'au bout", nl:"Een reeks helemaal beluisteren", en:"Listen to a whole series", es:"Escuchar una serie completa" }, "+5"],
    ["🎤", "سجّل صوتك وقارن",         { fr:"S'enregistrer et comparer", nl:"Jezelf opnemen en vergelijken", en:"Record yourself and compare", es:"Grabarte y comparar" }, "+3"],
    ["✏️", "كوّن كلمة واستمع إليها",   { fr:"Composer et lire un mot", nl:"Een woord samenstellen en lezen", en:"Build and read a word", es:"Formar y leer una palabra" }, "+3"],
    ["📖", "تعلّم حرفًا",              { fr:"Apprendre une lettre", nl:"Een letter leren", en:"Learn a letter", es:"Aprender una letra" }, "+10"],
    ["📝", "أرسل تمرينًا",            { fr:"Envoyer un exercice", nl:"Een oefening versturen", en:"Send an exercise", es:"Enviar un ejercicio" }, "+10"],
    ["🎯", "انجح في تحدّي اليوم",      { fr:"Réussir le défi du jour", nl:"De uitdaging van de dag halen", en:"Complete the daily challenge", es:"Superar el reto del día" }, "+25"],
    ["🎈", "فجّر البالون الصحيح",       { fr:"Éclater le bon ballon", nl:"De juiste ballon laten knallen", en:"Pop the right balloon", es:"Explotar el globo correcto" }, "+2"],
    ["🃏", "أكمل لعبة",                { fr:"Finir un jeu (bonus si très bien joué)", nl:"Een spel afmaken (bonus als het heel goed gaat)", en:"Finish a game (bonus if very well played)", es:"Terminar un juego (bonus si va muy bien)" }, "+5 / +15"]];

const GAME_CHALLENGES = [
    { id:"quiz8",    emoji:"🏆", ar:"احصل على 8/10 في اختبار",           tr:{ fr:"Obtiens au moins 8/10 à un quiz", nl:"Haal minstens 8/10 in een quiz", en:"Score at least 8/10 in a quiz", es:"Consigue al menos 8/10 en un cuestionario" }, target:1 },
    { id:"hq",       emoji:"🔊", ar:"أكمل اختبار المقاطع",              tr:{ fr:"Termine un quiz « Quelle syllabe entends-tu ? »", nl:"Maak een quiz « Welke lettergreep hoor je? »", en:"Finish a « Which syllable do you hear? » quiz", es:"Termina un cuestionario « ¿Qué sílaba oyes? »" }, target:1 },
    { id:"series",   emoji:"🎵", ar:"استمع إلى سلسلة حتى النهاية",       tr:{ fr:"Écoute une série de syllabes jusqu'au bout", nl:"Beluister een reeks lettergrepen helemaal", en:"Listen to a syllable series to the end", es:"Escucha una serie de sílabas hasta el final" }, target:1 },
    { id:"compare3", emoji:"🎤", ar:"سجّل صوتك وقارن 3 مرات",           tr:{ fr:"Enregistre-toi et compare 3 fois", nl:"Neem jezelf 3 keer op en vergelijk", en:"Record yourself and compare 3 times", es:"Grábate y compara 3 veces" }, target:3 },
    { id:"word3",    emoji:"✏️", ar:"كوّن كلمة من 3 مقاطع واستمع إليها", tr:{ fr:"Compose et écoute un mot de 3 syllabes", nl:"Maak en beluister een woord van 3 lettergrepen", en:"Build and listen to a 3-syllable word", es:"Forma y escucha una palabra de 3 sílabas" }, target:1 },
    { id:"listen15", emoji:"👂", ar:"استمع إلى 15 حرفًا أو مقطعًا",      tr:{ fr:"Écoute 15 lettres ou syllabes", nl:"Beluister 15 letters of lettergrepen", en:"Listen to 15 letters or syllables", es:"Escucha 15 letras o sílabas" }, target:15 },
    { id:"xp40",     emoji:"⭐", ar:"اجمع 40 نجمة اليوم",                tr:{ fr:"Gagne 40 ⭐ aujourd'hui", nl:"Verdien vandaag 40 ⭐", en:"Earn 40 ⭐ today", es:"Gana 40 ⭐ hoy" }, target:40 },
];

const HK_CAT_TOTAL = () => Object.fromEntries(Object.keys(HK_CATS).map(c => [c, hkAllSyllables(HK_CATS[c].keys).length]));
const GAME_BADGES = [
    { id:"words10", e:"🧩", ar:"10 كلمات", tr:{ fr:"10 mots lus", nl:"10 woorden gelezen", en:"10 words read", es:"10 palabras leídas" }, t:g => (g.c.wordsRead || 0) >= 10 },
    { id:"themes7", e:"🎨", ar:"المواضيع السبعة", tr:{ fr:"Les 7 thèmes", nl:"De 7 thema's", en:"The 7 themes", es:"Los 7 temas" }, t:g => !!g.c.themesAll },
    { id:"alTest", e:"🌗", ar:"الشمس والقمر", tr:{ fr:"Soleil et lune", nl:"Zon en maan", en:"Sun and moon", es:"Sol y luna" }, t:g => !!g.c.alTestOk },
    { id:"writeTest", e:"✍️", ar:"الكاتب الصغير", tr:{ fr:"Petit écrivain", nl:"Kleine schrijver", en:"Little writer", es:"Pequeño escritor" }, t:g => !!g.c.writeTestOk },
    { id:"sentTest", e:"💬", ar:"قارئ الجمل", tr:{ fr:"Lecteur de phrases", nl:"Zinnenlezer", en:"Sentence reader", es:"Lector de frases" }, t:g => !!g.c.sentTestOk },
    { id:"wordsTest", e:"📖", ar:"قارئ الكلمات", tr:{ fr:"Lecteur de mots", nl:"Woordenlezer", en:"Word reader", es:"Lector de palabras" }, t:g => !!g.c.wordTestOk },
    { id:"games10", e:"🎮", ar:"10 ألعاب", tr:{ fr:"10 jeux terminés", nl:"10 spellen gespeeld", en:"10 games finished", es:"10 juegos terminados" }, t:g => (g.c.games || 0) >= 10 },
    { id:"first_quiz", e:"🎯", ar:"أول اختبار", tr:{"fr": "Premier quiz", "nl": "Eerste quiz", "en": "First quiz", "es": "Primer cuestionario"}, t:g => g.c.quizzes >= 1 },
    { id:"perfect", e:"✨", ar:"بدون خطأ", tr:{"fr": "Un quiz sans faute", "nl": "Een foutloze quiz", "en": "A perfect quiz", "es": "Un cuestionario perfecto"}, t:g => g.c.perfect >= 1 },
    { id:"perfect10", e:"💎", ar:"10 اختبارات كاملة", tr:{"fr": "10 quiz sans faute", "nl": "10 foutloze quizzen", "en": "10 perfect quizzes", "es": "10 cuestionarios perfectos"}, t:g => g.c.perfect >= 10 },
    { id:"streak3", e:"🔥", ar:"3 أيام متتالية", tr:{"fr": "3 jours de suite", "nl": "3 dagen op rij", "en": "3 days in a row", "es": "3 días seguidos"}, t:g => g.best >= 3 },
    { id:"streak7", e:"☄️", ar:"أسبوع كامل", tr:{"fr": "7 jours de suite", "nl": "7 dagen op rij", "en": "7 days in a row", "es": "7 días seguidos"}, t:g => g.best >= 7 },
    { id:"streak30", e:"🏆", ar:"شهر كامل", tr:{"fr": "30 jours de suite", "nl": "30 dagen op rij", "en": "30 days in a row", "es": "30 días seguidos"}, t:g => g.best >= 30 },
    { id:"ear50", e:"👂", ar:"أذن ذهبية", tr:{"fr": "Bonne oreille : 50 syllabes maîtrisées", "nl": "Goed oor: 50 lettergrepen beheerst", "en": "Good ear: 50 syllables mastered", "es": "Buen oído: 50 sílabas dominadas"}, t:g => (g.hk?.all || 0) >= 50 },
    { id:"aui", e:"🔤", ar:"سيّد الحركات القصيرة", tr:{"fr": "Maître de a · u · i", "nl": "Meester van a · u · i", "en": "Master of a · u · i", "es": "Maestro de a · u · i"}, t:g => (g.hk?.short || 0) >= (HK_CAT_TOTAL().short) },
    { id:"madd", e:"🌊", ar:"سيّد المدّ", tr:{"fr": "Maître des voyelles longues", "nl": "Meester van de lange klinkers", "en": "Master of long vowels", "es": "Maestro de las vocales largas"}, t:g => (g.hk?.madd || 0) >= (HK_CAT_TOTAL().madd) },
    { id:"tanwin", e:"🎶", ar:"سيّد التنوين", tr:{"fr": "Maître du tanwin", "nl": "Meester van de tanwien", "en": "Master of tanwin", "es": "Maestro del tanwín"}, t:g => (g.hk?.tanwin || 0) >= (HK_CAT_TOTAL().tanwin) },
    { id:"voice10", e:"🎤", ar:"صوت جميل", tr:{"fr": "10 comparaisons de ma voix", "nl": "10 keer mijn stem vergeleken", "en": "Compared my voice 10 times", "es": "10 comparaciones de mi voz"}, t:g => g.c.compare >= 10 },
    { id:"builder10", e:"🧱", ar:"بنّاء الكلمات", tr:{"fr": "10 mots composés", "nl": "10 woorden samengesteld", "en": "10 words built", "es": "10 palabras formadas"}, t:g => g.c.words >= 10 },
    { id:"dj10", e:"🎧", ar:"عازف المقاطع", tr:{"fr": "10 séries écoutées", "nl": "10 reeksen beluisterd", "en": "10 series listened to", "es": "10 series escuchadas"}, t:g => g.c.series >= 10 },
    { id:"letters28", e:"🌟", ar:"كلّ الحروف", tr:{"fr": "Les 28 lettres apprises", "nl": "Alle 28 letters geleerd", "en": "All 28 letters learned", "es": "Las 28 letras aprendidas"}, t:g => (g.learned || 0) >= 28 },
    { id:"level5", e:"🦉", ar:"المستوى 5", tr:{"fr": "Niveau 5 atteint", "nl": "Niveau 5 bereikt", "en": "Level 5 reached", "es": "Nivel 5 alcanzado"}, t:g => gameLevel(g.xp) >= 5 },
    { id:"challenger", e:"🎖️", ar:"5 تحديات", tr:{"fr": "5 défis du jour réussis", "nl": "5 dagelijkse uitdagingen gehaald", "en": "5 daily challenges completed", "es": "5 retos del día superados"}, t:g => g.c.challenges >= 5 },
];

let _game = null, _gameSaveTimer = null, _gameQueue = [], _gameModalOpen = false;
window._game = null;
const gameActive = () => currentRole === "student" && !!_game;
const gameLevel = xp => GAME_LV.filter(t => xp >= t).length;            // 1 à 10
function gameTitle(lv) { const t = GAME_TITLES[lv - 1]; return gTr(t[0], t[1]); }
function gameYesterday() { const d = new Date(); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }
function gameHash(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
function gameCatMastered(data) {
    const r = data?.harakat?.r || {}, out = { all: 0 };
    Object.keys(HK_CATS).forEach(c => out[c] = 0);
    Object.entries(r).forEach(([id, v]) => { if (v[2] !== 1) return; out.all++; const c = hkCatOf(id.split("_").slice(1).join("_")); if (c) out[c]++; });
    return out;
}

function gameRollover() {
    const g = _game, today = todayLocalIso();
    if (g.day !== today) { g.day = today; g.dayXp = 0; g.dayListen = 0; g.dayGame = 0; }
    if (g.lastGoalDay !== today && g.lastGoalDay !== gameYesterday()) g.streak = 0; // série cassée
    if (g.ch?.day !== today) {
        const ch = GAME_CHALLENGES[gameHash(today + (currentUser || "")) % GAME_CHALLENGES.length];
        g.ch = { day: today, id: ch.id, n: 0, done: false };
    }
}

function initGame(data) {
    if (currentRole !== "student") { _game = window._game = null; renderGameBar(); return; }
    // Retour au menu (après une lettre, un quiz…) : on garde l'état du jeu en mémoire, qui est le plus récent.
    // Sinon, la copie relue dans la base (pas encore à jour) effaçait les étoiles qu'on venait de gagner.
    if (_game && _game._owner === currentUser) {
        _game.learned = data.learned?.length || 0;
        _game.hk = gameCatMastered(data);
        gameRollover(); gameCheckBadges(false); renderGameBar(); gameSave();
        return;
    }
    const g = Object.assign({ xp: 0, day: "", dayXp: 0, dayListen: 0, lastGoalDay: "", streak: 0, best: 0, ch: null, badges: [],
                              c: {}, hk: {}, learned: 0 }, data.game || {});
    g.c = Object.assign({ quizzes: 0, perfect: 0, series: 0, compare: 0, words: 0, challenges: 0 }, g.c || {});
    _game = window._game = g;
    Object.defineProperty(g, "_owner", { value: currentUser, enumerable: false, writable: true }); // jamais enregistré
    g.learned = data.learned?.length || 0;
    g.hk = gameCatMastered(data);
    gameRollover();
    gameCheckBadges(true); // badges déjà mérités : attribués sans fête
    renderGameBar();
    gameSave();
    const first = (document.getElementById("header-name")?.textContent || "").split(" ")[0];
    setTimeout(() => gameSay(`السلام عليكم ${first} 👋 ` + (g.streak ? `🔥 ${g.streak}` : "") + `<br>🎯 ${gameChallengeText()}`), 700);
}

function gameSave() {
    if (!_game || !currentUser) return;
    clearTimeout(_gameSaveTimer);
    _gameSaveTimer = setTimeout(() => {
        if (isDemoMode) { if (window._demoStudent) window._demoStudent.game = _game; return; }
        setDoc(doc(db, "eleves", currentUser), { game: _game }, { merge: true }).catch(e => console.warn("game save", e));
    }, 1200);
}

// Point d'entrée unique : chaque action de l'élève appelle gameEvent(...)
function gameEvent(type, info = {}) {
    if (!gameActive() || window._tourRunning) return;
    if (levelRevisionNoStars(type)) { gameMark(type); levelRevisionHint(); return; }
    gameMark(type);
    const g = _game;
    gameRollover();
    let xp = 0;
    switch (type) {
        case "listen":    if (g.dayListen < GAME_LISTEN_CAP) { g.dayListen++; xp = GAME_XP.listen; } break;
        case "quizRight": xp = GAME_XP.quizRight; break;
        case "quizDone":  g.c.quizzes++; xp = GAME_XP.quizDone;
                          if (info.score === info.total) { g.c.perfect++; xp += GAME_XP.quizPerfect; gameSound("win"); }
                          if (info.data) g.hk = gameCatMastered(info.data);
                          break;
        case "series":    g.c.series++; xp = GAME_XP.series; break;
        case "compare":   g.c.compare++; xp = GAME_XP.compare; break;
        case "word":      if (info.text && info.text !== g._lastWord) { g._lastWord = info.text; g.c.words++; xp = GAME_XP.word; } break;
        case "letter":    g.learned = info.n || g.learned; xp = GAME_XP.letter; break;
        case "exercise":  xp = GAME_XP.exercise; break;
        // 🧩 Niveau 2 · module 1 « Lire des mots »
        case "wordLearn": g.c.wordsRead = (g.c.wordsRead || 0) + 1; xp = 5; break;
        case "wordRight": xp = Math.max(0, Math.min(2, 60 - (g.dayWords || 0))); g.dayWords = (g.dayWords || 0) + xp; break;
        case "themeTest": g.c.themeTests = (g.c.themeTests || 0) + 1; xp = info.pass ? 20 : 5; if (info.pass) gameSound("win"); if (info.all) g.c.themesAll = 1; break;
        case "alTest":    g.c.alTests = (g.c.alTests || 0) + 1; xp = info.pass ? 20 : 5; if (info.pass) { g.c.alTestOk = 1; gameSound("win"); } break;
        case "writeTest": g.c.writeTests = (g.c.writeTests || 0) + 1; xp = info.pass ? 20 : 5; if (info.pass) { g.c.writeTestOk = 1; gameSound("win"); } break;
        case "sentTest":  g.c.sentTests = (g.c.sentTests || 0) + 1; xp = info.pass ? 20 : 5; if (info.pass) { g.c.sentTestOk = 1; gameSound("win"); } break;
        case "wordTest":  g.c.wordTests = (g.c.wordTests || 0) + 1; xp = info.pass ? 20 : 5; if (info.pass) { g.c.wordTestOk = 1; gameSound("win"); } break;
        // 🎮 Mini-jeux (ballons, memory) : plafond quotidien pour garder l'équilibre avec l'apprentissage
        case "gameRight": xp = Math.max(0, Math.min(GAME_XP.gameRight, GAME_GAMES_CAP - (g.dayGame || 0))); g.dayGame = (g.dayGame || 0) + xp; break;
        case "gameDone":  g.c.games = (g.c.games || 0) + 1;
                          xp = Math.max(0, Math.min(GAME_XP.gameDone + (info.bonus || 0), GAME_GAMES_CAP - (g.dayGame || 0))); g.dayGame = (g.dayGame || 0) + xp;
                          if (info.bonus) gameSound("win"); break;
    }
    // 🎯 Progression du défi du jour
    const ch = g.ch, def = GAME_CHALLENGES.find(c => c.id === ch?.id);
    if (def && !ch.done) {
        if (def.id === "quiz8"    && type === "quizDone" && info.total >= 10 && info.score >= 8) ch.n = 1;
        if (def.id === "hq"       && type === "quizDone" && info.mode === "harakat") ch.n = 1;
        if (def.id === "series"   && type === "series") ch.n++;
        if (def.id === "compare3" && type === "compare") ch.n++;
        if (def.id === "word3"    && type === "word" && (info.n || 0) >= 3) ch.n = 1;
        if (def.id === "listen15" && type === "listen") ch.n++;
    }
    if (xp) gameAddXp(xp);
    gameCheckChallenge();
    gameCheckBadges(false);
    renderGameBar();
    gameSave();
}

function gameAddXp(n) {
    const g = _game, before = gameLevel(g.xp), today = todayLocalIso();
    const champBefore = g.xp;
    g.xp += n; g.dayXp += n;
    champAfterXp(champBefore, g.xp);
    gameToast(`+${n} ⭐`);
    kidBuddyCheer();
    if (g.ch && g.ch.id === "xp40" && !g.ch.done) g.ch.n = g.dayXp;
    // 🔥 Objectif du jour
    if (g.dayXp >= GAME_GOAL && g.lastGoalDay !== today) {
        g.streak = g.lastGoalDay === gameYesterday() ? g.streak + 1 : 1;
        g.best = Math.max(g.best, g.streak);
        g.lastGoalDay = today;
        gameCelebrate("🔥", bi("هدف اليوم تحقّق!", "gGoalDone"), `🔥 ${g.streak} ${bi("أيام متتالية", "gStreak")}`);
    }
    const after = gameLevel(g.xp);
    if (after > before) gameCelebrate(champMode() === "pet" ? gameMascotAt(after - 1) : champEmoji(g), `${bi("المستوى", "gLevel")} ${after} !`,
        champMode() === "pet" ? `${bi("مستوى جديد! رفيقك كبر", "gLevelUp")} — ${gameTitle(after)}` : gameTitle(after));
}
function gameCheckChallenge() {
    const g = _game, def = GAME_CHALLENGES.find(c => c.id === g.ch?.id);
    if (!def || g.ch.done || g.ch.n < def.target) return;
    g.ch.done = true; g.c.challenges++;
    gameCelebrate(def.emoji, bi("نجحت في تحدّي اليوم! +25 ⭐", "gChallengeDone"), gTr(def.ar, def.tr));
    gameAddXp(GAME_XP.challenge);
}
function gameCheckBadges(silent) {
    const g = _game;
    GAME_BADGES.forEach(b => {
        if (g.badges.includes(b.id) || !b.t(g)) return;
        g.badges.push(b.id);
        if (!silent) gameCelebrate(b.e, bi("وسام جديد!", "gNewBadge"), gTr(b.ar, b.tr));
    });
}
const gameChallengeDef = () => GAME_CHALLENGES.find(c => c.id === _game?.ch?.id);
function gameChallengeText() {
    const d = gameChallengeDef(); if (!d) return "";
    return `${d.emoji} ${gTr(d.ar, d.tr)}`;
}

// ---------- Affichage : la barre de jeu ----------
function renderGameBar() {
    let bar = document.getElementById("game-bar");
    if (!bar) {
        const anchor = document.querySelector("#screen-menu .progress-section");
        if (!anchor) return;
        bar = document.createElement("div"); bar.id = "game-bar"; anchor.before(bar);
    }
    if (!gameActive()) { bar.innerHTML = ""; return; }
    // 🧹 Menu épuré : plus de bandeau « champion » ni de ligne « objectif / défi du jour ».
    // Les étoiles continuent d'être comptées en coulisse ; seul le bouton de retour de la démo reste.
    if (window.HOUROUF_SHOW_GAME_BAR !== true) {   // pour les faire revenir : window.HOUROUF_SHOW_GAME_BAR = true
        bar.innerHTML = isDemoMode ? `<button class="gb-demo-back" onclick="demoBackToDirector()">⬅️ ${bi("العودة إلى عرض المدير", "gDemoBack")}</button>` : "";
        return;
    }
    const g = _game, lv = gameLevel(g.xp), lo = GAME_LV[lv - 1], hi = GAME_LV[lv];
    const lvPct = hi ? Math.round((g.xp - lo) / (hi - lo) * 100) : 100;
    const goalPct = Math.min(100, Math.round(g.dayXp / GAME_GOAL * 100));
    const def = gameChallengeDef();
    const chPct = def ? Math.min(100, Math.round(g.ch.n / def.target * 100)) : 0;
    bar.innerHTML = `
    ${champMode() !== "pet" ? champBarHtml() : `<div class="game-bar">
        <button class="gb-mascot" onclick="gameMascotTalk()" title="${gameTitle(lv)}"><span id="gb-mascot-emoji">${gameMascotAt(lv - 1)}</span></button>
        <div class="gb-main">
            <div class="gb-level">${bi("المستوى", "gLevel")} ${lv} · ${gameTitle(lv)}</div>
            <div class="gb-bar"><span style="width:${lvPct}%"></span></div>
            <div class="gb-xp">⭐ ${g.xp}${hi ? ` / ${hi}` : ""}</div>
        </div>
        <div class="gb-chips">
            <button class="gb-chip ${g.lastGoalDay === todayLocalIso() ? "gb-fire-on" : ""}" onclick="openGameHowTo()" title="${bi("أيام متتالية", "gStreak")}">🔥 ${g.streak}</button>
            <button class="gb-chip" onclick="openGameBadges()" title="${bi("أوسمتي", "gBadges")}">🏅 ${g.badges.length}</button>
            <button class="gb-chip gb-pet ${g.champ ? "" : "gb-pet-new"}" onclick="openPetPicker()" title="${bi("اختر بطلك", "champChoose")}">🏆</button>
            <button class="gb-chip gb-tour" onclick="openTourMenu()" title="${bi("كيف تعمل؟", "tourHelp")}">🎬</button>
        </div>
        <div id="gb-bubble" class="gb-bubble hidden"></div>
    </div>`}
    <div class="gb-goals">
        <button class="gb-goal" onclick="openGameHowTo()">
            <span class="gb-goal-label">⭐ ${bi("هدف اليوم", "gGoal")}</span>
            <span class="gb-goal-bar"><span style="width:${goalPct}%"></span></span>
            <span class="gb-goal-num">${Math.min(g.dayXp, GAME_GOAL)}/${GAME_GOAL}</span>
        </button>
        ${def ? `<button class="gb-goal gb-challenge ${g.ch.done ? "done" : ""}" onclick="gameSay('🎯 ' + gameChallengeText())">
            <span class="gb-goal-label">🎯 ${bi("تحدّي اليوم", "gChallenge")}</span>
            <span class="gb-goal-text">${def.emoji} ${currentUILang ? gOnly(def.tr) : def.ar}</span>
            <span class="gb-goal-num">${g.ch.done ? "✅" : `${Math.min(g.ch.n, def.target)}/${def.target}`}</span>
        </button>` : ""}
    </div>
    ${isDemoMode ? `<button class="gb-demo-back" onclick="demoBackToDirector()">⬅️ ${bi("العودة إلى عرض المدير", "gDemoBack")}</button>` : ""}`;
}

// Le compagnon parle (bulle)
function gameSay(html) {
    const b = document.getElementById("gb-bubble"); if (!b) return;
    b.innerHTML = html; b.classList.remove("hidden");
    clearTimeout(b._t); b._t = setTimeout(() => b.classList.add("hidden"), 4500);
    const m = document.getElementById("gb-mascot-emoji"); if (m) { m.classList.remove("gb-hop"); void m.offsetWidth; m.classList.add("gb-hop"); }
}
window.gameMascotTalk = () => {
    if (!_game) return;
    const g = _game, lv = gameLevel(g.xp), hi = GAME_LV[lv], def = gameChallengeDef();
    const tips = [];
    if (g.dayXp < GAME_GOAL) tips.push(`⭐ ${GAME_GOAL - g.dayXp} → 🔥 ${bi("هدف اليوم", "gGoal")}`);
    if (def && !g.ch.done) tips.push(`🎯 ${gameChallengeText()}`);
    if (hi) tips.push(`${gameMascotAt(lv)} ⭐ ${hi - g.xp} → ${bi("المستوى", "gLevel")} ${lv + 1}`);
    const cheers = [["أحسنت!", { fr:"Bravo !", nl:"Goed zo!", en:"Well done!", es:"¡Bravo!" }], ["واصل!", { fr:"Continue !", nl:"Ga zo door!", en:"Keep going!", es:"¡Sigue así!" }],
                    ["أنت بطل!", { fr:"Tu es un champion !", nl:"Je bent een kampioen!", en:"You're a champion!", es:"¡Eres un campeón!" }], ["رائع!", { fr:"Super !", nl:"Super!", en:"Great!", es:"¡Genial!" }]];
    const ch = cheers[Math.floor(Math.random() * cheers.length)];
    tips.push("💪 " + gTr(ch[0], ch[1]));
    gameSay(tips[Math.floor(Math.random() * tips.length)]);
};

// Petit « +5 ⭐ » qui s'envole
function gameToast(text) {
    const t = document.createElement("div");
    t.className = "gb-toast"; t.textContent = text;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 1300);
}

// Fêtes : une à la fois (file d'attente)
function gameCelebrate(emoji, title, sub) {
    _gameQueue.push({ emoji, title, sub });
    if (!_gameModalOpen) gameNextCelebration();
}
function gameNextCelebration() {
    const c = _gameQueue.shift();
    if (!c) { _gameModalOpen = false; return; }
    _gameModalOpen = true;
    gameSound("fanfare"); gameConfetti();
    const m = document.createElement("div");
    m.className = "gb-modal-bg";
    m.innerHTML = `<div class="gb-modal">${_kidPic ? `<img class="gb-modal-kid" src="${_kidPic}" alt="">` : ""}<div class="gb-modal-emoji">${c.emoji}</div><h2>${c.title}</h2><p>${c.sub || ""}</p>
        <button class="btn-primary" onclick="this.closest('.gb-modal-bg').remove(); gameNextCelebration();">🎉 ${bi("رائع!", "gSuper")}</button></div>`;
    document.body.appendChild(m);
}
window.gameNextCelebration = gameNextCelebration;
window.gameSay = gameSay; window.gameChallengeText = gameChallengeText; // appelés depuis la barre de jeu
function gameConfetti() {
    const colors = ["#FF6B6B", "#FFE66D", "#4ECDC4", "#764ba2", "#6BCB77", "#f5a623"];
    for (let i = 0; i < 70; i++) {
        const p = document.createElement("span");
        p.className = "gb-confetti";
        p.style.left = Math.random() * 100 + "vw";
        p.style.background = colors[i % colors.length];
        p.style.animationDelay = Math.random() * .4 + "s";
        p.style.transform = `rotate(${Math.random() * 360}deg)`;
        document.body.appendChild(p);
        setTimeout(() => p.remove(), 2600);
    }
}
function gameSound(kind) {
    try {
        const ctx = getAudioCtx(), now = ctx.currentTime;
        const notes = kind === "fanfare" ? [523, 659, 784, 1047] : kind === "no" ? [262, 220] : [659, 988];
        notes.forEach((f, i) => {
            const o = ctx.createOscillator(), g = ctx.createGain();
            o.type = "triangle"; o.frequency.value = f;
            g.gain.setValueAtTime(0.0001, now + i * .11);
            g.gain.exponentialRampToValueAtTime(0.18, now + i * .11 + .02);
            g.gain.exponentialRampToValueAtTime(0.0001, now + i * .11 + .25);
            o.connect(g); g.connect(ctx.destination); o.start(now + i * .11); o.stop(now + i * .11 + .3);
        });
    } catch (e) {}
}

// Fenêtres : badges et « comment gagner des étoiles »
function gameOpenSheet(html) {
    const m = document.createElement("div");
    m.className = "gb-modal-bg";
    m.onclick = e => { if (e.target === m) m.remove(); };
    m.innerHTML = `<div class="gb-modal gb-sheet">${html}<button class="btn-secondary" onclick="this.closest('.gb-modal-bg').remove()">✕</button></div>`;
    document.body.appendChild(m);
}
window.openGameBadges = () => {
    if (!_game) return;
    gameOpenSheet(`<h2>🏅 ${bi("أوسمتي", "gBadges")} (${_game.badges.length}/${GAME_BADGES.length})</h2>
        <div class="gb-badges">${GAME_BADGES.map(b => {
            const on = _game.badges.includes(b.id);
            return `<div class="gb-badge ${on ? "on" : ""}"><div class="gb-badge-e">${on ? b.e : "🔒"}</div><div class="gb-badge-ar">${b.ar}</div>${currentUILang ? `<div class="gb-badge-fr">${gOnly(b.tr)}</div>` : ""}</div>`;
        }).join("")}</div>`);
};
window.openGameHowTo = () => {
    if (!_game) return;
    const g = _game;
    gameOpenSheet(`<h2>🔥 ${g.streak} ${bi("أيام متتالية", "gStreak")}</h2>
        <p class="gb-sheet-sub">⭐ ${GAME_GOAL} / ${bi("هدف اليوم", "gGoal")} → 🔥 +1</p>
        <h3>${bi("كيف تربح النجوم", "gHowTo")}</h3>
        <div class="gb-howto">${GAME_HOWTO.map(([e, ar, tr, x]) => `<div><span>${e}</span><span>${gTr(ar, tr)}</span><strong>${x} ⭐</strong></div>`).join("")}</div>
        <h3>${petStages(g).map((m, i) => `<span class="gb-evo ${gameLevel(g.xp) > i ? "on" : ""}" title="${bi("المستوى", "gLevel")} ${i + 1}">${m}</span>`).join("")}</h3>`);
};

// Résumé pour les tableaux de bord prof / directeur
function gameSummaryHtml(data) {
    const g = data?.game; if (!g || !g.xp) return "";
    const alive = g.lastGoalDay === todayLocalIso() || g.lastGoalDay === gameYesterday();
    const m = champMode(g), champ = m === "lift" ? ` · 🏋️ ${champKgTxt(champKg(g.xp))} kg` : m === "duel" ? ` · 🤺 ${champDuel(g.xp).wins} ⚔️` : "";
    return ` <span class="gb-mini">${m === "pet" ? gameMascotAt(gameLevel(g.xp) - 1, g) : champEmoji(g)} ${gameLevel(g.xp)}${champ}${alive && g.streak ? ` · 🔥${g.streak}` : ""}</span>`;
}

// ============================================================
//  🎬 DÉMO DIRECTEUR : nouveautés + essai de l'espace élève
// ============================================================
function demoStudentData() {
    const advanced = (window._demoData?.students || []).map(([, d]) => d).sort((a, b) => harakatStats(b).pct - harakatStats(a).pct)[2];
    const today = todayLocalIso();
    return {
        learned: advanced ? advanced.learned.slice(0, 18) : [0, 1, 2, 3, 4, 5],
        quizScores: advanced ? advanced.quizScores.slice() : [],
        harakat: advanced ? JSON.parse(JSON.stringify(advanced.harakat)) : { r: {} },
        quranMemorized: advanced ? advanced.quranMemorized : {},
        schoolId: "demo_school", classId: "demo_c1", lastActivity: new Date().toISOString(),
        game: { xp: 455, day: today, dayXp: 12, dayListen: 4, lastGoalDay: gameYesterday(), streak: 5, best: 6,
                ch: null, badges: [], c: { quizzes: 9, perfect: 2, series: 4, compare: 7, words: 6, challenges: 3 }, hk: {}, learned: 18 },
    };
}
function renderDemoNews() {
    const screen = document.getElementById("screen-schooladmin");
    if (!screen) return;
    let box = document.getElementById("demo-news");
    if (!box) { box = document.createElement("div"); box.id = "demo-news"; screen.querySelector(".admin-tabs")?.before(box); }
    if (!isDemoMode) { box.innerHTML = ""; return; }
    const L = currentUILang || "ar"; // "ar" = présentation en arabe seulement
    const N = (e, ar, t, d) => [e, ar, L === "ar" ? "" : (t[L] || t.fr), d[L] || d.fr];
    const pupil = [
        N("🔤", "الحركات بصوت المعلم", { fr:"Harakat avec la voix de l'enseignant", nl:"Harakat met de stem van de leerkracht", en:"Harakat in the teacher's voice", es:"Harakat con la voz del profesor" },
               { ar:"303 مقاطع: الحركات القصيرة والسكون والمدّ والشدّة والتنوين", fr:"303 syllabes : voyelles brèves, soukoun, madd, chadda, tanwin", nl:"303 lettergrepen: korte klinkers, soekoen, madd, sjadda, tanwien", en:"303 syllables: short vowels, sukun, madd, shadda, tanwin", es:"303 sílabas: vocales breves, sukún, madd, shadda, tanwín" }),
        N("🎵", "سلاسل المقاطع وتكوين الكلمات", { fr:"Séries de syllabes et mots", nl:"Lettergreepreeksen en woorden", en:"Syllable series and words", es:"Series de sílabas y palabras" },
               { ar:"قراءة متتالية بالسرعة المختارة، ثمّ يكوّن التلميذ كلماته ويسمعها مقروءةً موصولة", fr:"Lecture en série à la vitesse choisie, puis l'élève compose ses mots et les entend lus d'un trait", nl:"Reeksen op het gekozen tempo; daarna maakt de leerling woorden en hoort ze vloeiend gelezen", en:"Series at the chosen speed; then the pupil builds words and hears them read smoothly", es:"Series a la velocidad elegida; luego el alumno forma palabras y las oye leídas de corrido" }),
        N("🎤", "استمع إلى نفسك وقارن", { fr:"Écoute-toi et compare", nl:"Luister naar jezelf en vergelijk", en:"Listen to yourself and compare", es:"Escúchate y compara" },
               { ar:"تسجيل على الجهاز فقط: لا يُرسَل شيء ولا يُحفَظ", fr:"Enregistrement 100 % local : rien n'est envoyé ni stocké", nl:"100 % lokale opname: niets wordt verzonden of bewaard", en:"100% local recording: nothing is sent or stored", es:"Grabación 100 % local: nada se envía ni se guarda" }),
        N("🎮", "مغامرة حروفي", { fr:"Hourouf Aventure", nl:"Hourouf Avontuur", en:"Hourouf Adventure", es:"Aventura Hourouf" },
               { ar:"نجوم، ورفيق يكبر، وسلسلة أيّام 🔥، وتحدٍّ يوميّ، وأوسمة", fr:"Étoiles, compagnon qui grandit, série de jours 🔥, défi du jour, badges", nl:"Sterren, een maatje dat groeit, dagenreeks 🔥, dagelijkse uitdaging, badges", en:"Stars, a growing buddy, day streak 🔥, daily challenge, badges", es:"Estrellas, un compañero que crece, racha de días 🔥, reto del día, insignias" }),
        N("📖", "القرآن آيةً بعد آية", { fr:"Le Coran, verset par verset", nl:"De Koran, vers na vers", en:"The Quran, verse by verse", es:"El Corán, versículo a versículo" },
               { ar:"النصّ والتلاوة متطابقان، مع ترجمة بالفرنسية والهولندية والإنجليزية والإسبانية، ورابط لقرّاء آخرين", fr:"Texte et récitation alignés, traduction FR · NL · EN · ES, lien vers d'autres récitateurs", nl:"Tekst en recitatie op elkaar afgestemd, vertaling FR · NL · EN · ES, link naar andere reciteurs", en:"Text and recitation aligned, FR · NL · EN · ES translation, link to other reciters", es:"Texto y recitación alineados, traducción FR · NL · EN · ES, enlace a otros recitadores" }),
    ];
    const school = [
        N("📊", "متابعة دقيقة", { fr:"Un suivi précis", nl:"Nauwkeurige opvolging", en:"Detailed tracking", es:"Seguimiento detallado" },
               { ar:"الحروف والحركات والاختبارات وأسماء السور المحفوظة، لكلّ تلميذ ولكلّ قسم", fr:"Lettres, harakat, quiz et noms des sourates mémorisées, par élève et par classe", nl:"Letters, harakat, quizzen en namen van de gememoriseerde soera's, per leerling en per klas", en:"Letters, harakat, quizzes and names of memorised surahs, per pupil and per class", es:"Letras, harakat, cuestionarios y nombres de las suras memorizadas, por alumno y por clase" }),
        N("📱", "دخول سهل ورمز QR", { fr:"Connexion simple + QR code", nl:"Eenvoudig aanmelden + QR-code", en:"Easy sign-in + QR code", es:"Acceso fácil + código QR" },
               { ar:"استقبال مطمئن، ودخول في 3 خطوات، ورمز QR يكتب رمز المدرسة تلقائيًا", fr:"Accueil rassurant, connexion en 3 étapes ; le QR de l'école remplit le code tout seul", nl:"Geruststellend onthaal, aanmelden in 3 stappen; de QR-code vult de schoolcode zelf in", en:"Friendly welcome, 3-step sign-in; the school QR fills in the code", es:"Bienvenida tranquilizadora, acceso en 3 pasos; el QR rellena el código" }),
        N("🧭", "مساعد دائم وجولات", { fr:"Assistant ❓ et visites animées", nl:"Assistent ❓ en rondleidingen", en:"❓ Assistant and animated tours", es:"Asistente ❓ y visitas animadas" },
               { ar:"في كلّ شاشة: ماذا أفعل، وما الجديد، وجولة مشروحة بالصوت", fr:"Sur chaque écran : quoi faire, les nouveautés, et une visite commentée à voix haute", nl:"Op elk scherm: wat te doen, het nieuws en een rondleiding met stem", en:"On every screen: what to do, what's new, and a spoken tour", es:"En cada pantalla: qué hacer, novedades y una visita narrada" }),
        N("🌍", "أربع لغات", { fr:"4 langues à côté de l'arabe", nl:"4 talen naast het Arabisch", en:"4 languages alongside Arabic", es:"4 idiomas junto al árabe" },
               { ar:"الفرنسية والهولندية والإنجليزية والإسبانية: للتلاميذ والأولياء والمعلّمين والإدارة", fr:"Français, néerlandais, anglais, espagnol : élèves, parents, professeurs, direction", nl:"Frans, Nederlands, Engels, Spaans: leerlingen, ouders, leerkrachten, directie", en:"French, Dutch, English, Spanish: pupils, parents, teachers, principal", es:"Francés, neerlandés, inglés, español: alumnos, padres, profesores, dirección" }),
        N("👪", "التسجيلات عبر الوالدين", { fr:"Enregistrements via les parents", nl:"Opnames via de ouders", en:"Recordings via the parents", es:"Grabaciones a través de los padres" },
               { ar:"يصل صوت التلميذ أوّلًا إلى الوالدين، فيختاران ما يُرسَل إلى المعلّم", fr:"La voix de l'élève va d'abord aux parents, qui choisissent quoi transmettre au professeur", nl:"De stem van de leerling gaat eerst naar de ouders, die kiezen wat naar de leerkracht gaat", en:"The pupil's voice goes to the parents first, who choose what to pass on to the teacher", es:"La voz del alumno va primero a los padres, que eligen qué enviar al profesor" }),
        N("📷", "النسخة العائلية", { fr:"Version famille", nl:"Gezinsversie", en:"Family version", es:"Versión familiar" },
               { ar:"لكلّ طفل صورته شعارًا ومساره الخاصّ", fr:"Chaque enfant a sa photo comme logo et son propre parcours", nl:"Elk kind heeft zijn foto als logo en zijn eigen traject", en:"Each child has their photo as a logo and their own path", es:"Cada niño tiene su foto como logo y su propio recorrido" }),
    ];
    const tx = (o) => o[L] || o.fr;
    const card = ([e, ar, t, d]) => `<div class="demo-news-card"><div class="dn-e">${e}</div><div class="dn-ar">${ar}</div>${t ? `<div class="dn-fr"><bdi>${t}</bdi></div>` : ""}<div class="dn-txt"><bdi>${d}</bdi></div></div>`;
    const flags = { ar:"ع العربية", fr:"🇫🇷 FR", nl:"🇧🇪 NL", en:"🇬🇧 EN", es:"🇪🇸 ES" };
    box.innerHTML = `<div class="demo-news" dir="${L === "ar" ? "rtl" : "ltr"}">
        <div class="demo-news-title">✨ الجديد في حروفي${L === "ar" ? "" : ` / <bdi>${tx({ fr:"Nouveautés", nl:"Nieuw", en:"What's new", es:"Novedades" })}</bdi>`}</div>
        <div class="demo-langs"><span>${tx({ ar:"لغة العرض:", fr:"Langue de présentation :", nl:"Taal van de voorstelling:", en:"Presentation language:", es:"Idioma de la presentación:" })}</span>
            ${["ar", ...WL_LANGS].map(l => `<button class="demo-lang${l === L ? " on" : ""}" onclick="demoSetLang('${l}')">${flags[l]}</button>`).join("")}</div>
        <div class="demo-actions">
            <button class="demo-tour-btn" onclick="startTour('director')">🎬 ${tx({ ar:"عرض مشروح (دقيقتان)", fr:"Présentation guidée (2 min)", nl:"Begeleide voorstelling (2 min)", en:"Guided presentation (2 min)", es:"Presentación guiada (2 min)" })}</button>
            <button class="demo-try-btn" onclick="demoTryStudent()">👦 جرّب فضاء التلميذ${L === "ar" ? "" : ` / <bdi>${tx({ fr:"Essayer l'espace élève", nl:"Het leerlingenportaal proberen", en:"Try the pupil space", es:"Probar el espacio del alumno" })}</bdi>`}</button>
        </div>
        <div class="demo-news-group">👦 ${tx({ ar:"للتلميذ", fr:"Pour l'élève", nl:"Voor de leerling", en:"For the pupil", es:"Para el alumno" })}</div>
        <div class="demo-news-grid">${pupil.map(card).join("")}</div>
        <div class="demo-news-group">🏫 ${tx({ ar:"للمدرسة والأسر", fr:"Pour l'école et les familles", nl:"Voor de school en de gezinnen", en:"For the school and families", es:"Para la escuela y las familias" })}</div>
        <div class="demo-news-grid">${school.map(card).join("")}</div>
    </div>`;
}
// Démo : change la langue de présentation sans quitter la démo
window.demoSetLang = (lang) => {
    if (!isDemoMode || !window._demoData) return;
    const ui = lang === "ar" ? "" : lang; // "ar" : arabe seul, sans langue à côté
    window._demoData.school.uiLang = ui;
    applyFeatureTranslations(ui);
    loadDemoDashboard(window._demoData);
    renderDemoNews();
};
window.demoTryStudent = async () => {
    if (!isDemoMode) return;
    if (demoUsage().ms >= DEMO_STUDENT_MINUTES_PER_DAY * 60000) { alert(demoLimitText()); return; }
    demoStartTimer();
    window._demoStudent = window._demoStudent || demoStudentData();
    currentRole = "student"; currentUser = "demo_student"; currentClassId = "demo_c1";
    const hn = document.getElementById("header-name"); if (hn) hn.textContent = "Yasmine (démo)";
    await window.showMenu();
};
window.demoBackToDirector = () => {
    demoStopTimer();
    hkSeriesStop(); hkMicReset();
    currentRole = "schooladmin"; currentUser = "demo_admin";
    _game = window._game = null; renderGameBar();
    showScreen("screen-schooladmin");
};

// ============================================================
//  👪 ENREGISTREMENTS DE L'ÉLÈVE : d'abord chez les parents
//  L'élève envoie → les parents écoutent → ils transmettent (ou suppriment).
//  Le professeur ne reçoit que ce que les parents ont choisi de transmettre.
// ============================================================
let parentRecStudent = null;
async function loadParentRecordings(studentId) {
    parentRecStudent = studentId;
    let items = [];
    try {
        const snap = await getDocs(collection(db, "eleves", studentId, "recordings"));
        snap.forEach(s => items.push({ id: s.id, ...s.data() }));
    } catch (e) { return; }
    const box = document.getElementById("parent-recordings");
    if (!box) return;
    items.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const waiting = items.filter(i => i.status === "parent");
    const sent = items.filter(i => i.status !== "parent").slice(0, 5);
    const icons = { quran: "📖", vocab: "🔤", letter: "✏️" };
    const row = (it, pending) => `
        <div class="pr-item ${pending ? "pending" : ""}">
            <div class="pr-head">${icons[it.type] || "🎙️"} <strong>${it.itemLabel || ""}</strong> ${it.refText ? "— " + it.refText : ""}
                <span class="pr-date">📅 ${new Date(it.date).toLocaleDateString("fr-FR")}</span></div>
            <audio src="${it.url}" controls preload="none" onplay="boostPlayer(this)"></audio>
            ${pending
                ? `<div class="pr-actions">
                       <button class="btn-admin-add" onclick="parentForwardRecording('${it.id}')">📤 ${bi("إرسال إلى المعلم", "prForward")}</button>
                       <button class="btn-delete" onclick="parentDeleteRecording('${it.id}')">🗑️ ${bi("حذف", "delete")}</button>
                   </div>`
                : `<div class="pr-done">✅ ${bi("أُرسل إلى المعلم", "prForwarded")}${it.reviewed ? " · 👂 " + bi("تمّت المراجعة", "reviewed") : ""}</div>`}
        </div>`;
    box.innerHTML = `
        <div class="pr-box">
            <h3>🎙️ ${bi("تسجيلات طفلك", "prTitle")} ${waiting.length ? `<span class="notif-badge">${waiting.length}</span>` : ""}</h3>
            <p class="pr-intro">🔒 ${bi("استمع إلى التسجيلات ثم اختر ما ترسله إلى المعلم", "prIntro")}</p>
            ${waiting.length ? waiting.map(it => row(it, true)).join("") : `<p class="pr-none">${bi("لا توجد تسجيلات في الانتظار", "prNone")}</p>`}
            ${sent.length ? `<details class="pr-sent"><summary>✅ ${bi("أُرسل إلى المعلم", "prForwarded")} (${sent.length})</summary>${sent.map(it => row(it, false)).join("")}</details>` : ""}
        </div>`;
}
window.parentForwardRecording = async (id) => {
    await updateDoc(doc(db, "eleves", parentRecStudent, "recordings", id), { status: "teacher", forwardedAt: new Date().toISOString() });
    loadParentRecordings(parentRecStudent);
};
window.parentDeleteRecording = async (id) => {
    if (!confirm(bi("حذف هذا التسجيل نهائيًا؟", "prConfirmDelete"))) return;
    await deleteDoc(doc(db, "eleves", parentRecStudent, "recordings", id));
    loadParentRecordings(parentRecStudent);
};

// ============================================================
//  📷 VERSION FAMILLE : une photo pour chaque enfant
//  Le parent choisit la photo ; elle est réduite (≈ 30 Ko) et rangée dans la fiche de l'enfant.
//  L'enfant la voit en grand, entourée d'une couronne de fleurs, à son arrivée dans l'appli.
// ============================================================
function renderParentPhoto(studentId, photo) {
    const box = document.getElementById("parent-photo");
    if (!box) return;
    box.innerHTML = `<div class="pr-box p-photo">
        <h3>📷 ${bi("صورة طفلي", "pPhotoTitle")}</h3>
        <div class="p-photo-view">${photo ? logoWreathHtml(photo, "small") : `<div class="p-photo-empty">👦👧</div>`}</div>
        <p class="pr-intro">🔒 ${bi("تظهر في فضاء طفلك محاطة بالأزهار", "pPhotoHint")}</p>
        <div class="pr-actions" style="justify-content:center">
            <label class="btn-admin-add p-photo-btn">🖼️ ${bi("اختر صورة", "pPhotoChoose")}
                <input type="file" accept="image/*" onchange="parentPickPhoto(this, '${studentId}')" hidden></label>
            ${photo ? `<button class="btn-delete" onclick="parentRemovePhoto('${studentId}')">🗑️ ${bi("إزالة الصورة", "pPhotoRemove")}</button>` : ""}
        </div>
    </div>`;
}
// Recadre au centre en carré et réduit à 320 × 320 px (JPEG) : léger pour Firestore et rapide à afficher
function resizePhotoToDataUrl(file, size = 320) {
    return new Promise((resolve, reject) => {
        const img = new Image(), url = URL.createObjectURL(file);
        img.onload = () => {
            const s = Math.min(img.width, img.height), c = document.createElement("canvas");
            c.width = c.height = size;
            c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
            URL.revokeObjectURL(url);
            resolve(c.toDataURL("image/jpeg", 0.82));
        };
        img.onerror = reject;
        img.src = url;
    });
}
window.parentPickPhoto = async (input, studentId) => {
    const file = input.files?.[0]; if (!file) return;
    try {
        const dataUrl = await resizePhotoToDataUrl(file);
        await updateDoc(doc(db, "eleves", studentId), { photo: dataUrl });
        renderParentPhoto(studentId, dataUrl);
        gameToast("✅ " + bi("تم حفظ الصورة!", "pPhotoSaved"));
    } catch (e) { alert("❌ " + e.message); }
};
window.parentRemovePhoto = async (studentId) => {
    await updateDoc(doc(db, "eleves", studentId), { photo: deleteField() });
    renderParentPhoto(studentId, "");
};
// Côté enfant : sa photo (ou l'image qu'il a choisie) l'accompagne pendant tout son apprentissage
let childWelcomeShown = false;
function applyChildPhoto(data) {
    if (currentRole !== "student") return;
    _kidPic = kidPicUrl(data);
    renderKidBuddy();
    if (!_kidPic) return;
    if (currentOrgType === "family") { // en famille, elle remplace aussi le logo dans l'en-tête
        const img = document.getElementById("header-logo-img"), emoji = document.getElementById("header-logo-emoji");
        if (img) { img.src = _kidPic; img.classList.remove("hidden"); img.classList.add("child-photo-header"); }
        if (emoji) emoji.classList.add("hidden");
    }
    if (childWelcomeShown) return;
    childWelcomeShown = true;
    const first = (document.getElementById("header-name")?.textContent || "").split(" ")[0];
    const overlay = document.createElement("div");
    overlay.className = "child-welcome";
    overlay.innerHTML = `<div class="wreath-pop">${logoWreathHtml(_kidPic, "big")}</div>
        <p class="child-welcome-name">🌸 ${bi("مرحبًا", "welcomeChild")} ${first} 🌸</p>`;
    overlay.onclick = () => overlay.remove();
    document.body.appendChild(overlay);
    requestAnimationFrame(() => { overlay.classList.add("in"); overlay.querySelector(".wreath-pop").classList.add("in"); });
    setTimeout(() => { overlay.classList.remove("in"); setTimeout(() => overlay.remove(), 450); }, 2600);
}

// ============================================================
//  🎬 VISITES ANIMÉES — « vidéos » générées automatiquement par l'appli
//  L'appli se montre elle-même : un doigt animé touche les vrais boutons,
//  un projecteur éclaire chaque zone, sous-titres arabe + langue de l'école,
//  voix de synthèse. Toujours à jour : la visite utilise l'appli telle qu'elle est.
// ============================================================
const T = (ar, fr, nl, en, es) => ({ ar, tr: { fr, nl, en, es } });
const tabBtn = name => document.getElementById("tab-btn-" + name);
const goTab = name => () => window.switchTab(name, tabBtn(name));

const TOURS = {
  general: { icon: "🎬", title: T("جولة في حروفي", "Découvrir حروفي", "حروفي ontdekken", "Discover حروفي", "Descubrir حروفي"), steps: [
    // audio : enregistrement du professeur dans sons/tour/ (voix arabe) ; s'il manque, la voix de l'appareil lit arLong
    { sel: null, audio: "tour_1", arLong: "مَرْحَبًا بِكَ فِي حُرُوفِي! تَعَالَ أُرِيكَ كَيْفَ تَتَعَلَّمُ العَرَبِيَّةَ وَأَنْتَ تَلْعَبُ.", ...T("مرحبًا! سأريك كيف تتعلّم مع حروفي", "Bienvenue ! Je vais te montrer comment apprendre l'arabe en jouant avec حروفي.", "Welkom! Ik laat je zien hoe je met حروفي Arabisch leert terwijl je speelt.", "Welcome! Let me show you how to learn Arabic while playing with حروفي.", "¡Bienvenido! Te muestro cómo aprender árabe jugando con حروفي.") },
    { sel: "#lvl-switch", audio: "tour_2", arLong: "هُنَا مُسْتَوَيَانِ: المُسْتَوَى الأَوَّلُ لِلْحُرُوفِ، وَالمُسْتَوَى الثَّانِي لِلْكَلِمَاتِ، يَفْتَحُهُ لَكَ مُعَلِّمُكَ عِنْدَمَا تُتْقِنُ الحُرُوفَ.", ...T("مستويان: الحروف ثمّ الكلمات", "Il y a deux niveaux : le niveau 1 pour les lettres, le niveau 2 pour les mots, que ton professeur t'ouvre quand tu maîtrises les lettres.", "Er zijn twee niveaus: niveau 1 voor de letters, niveau 2 voor de woorden, dat je leraar opent als je de letters kent.", "There are two levels: level 1 for letters, level 2 for words, which your teacher opens once you know the letters.", "Hay dos niveles: el nivel 1 para las letras y el nivel 2 para las palabras, que tu profesor abre cuando dominas las letras.") },
    { do: goTab("learn"), sel: "#lettersGrid", audio: "tour_5", arLong: "فِي «تَعَلَّمْ»، اضْغَطْ عَلَى حَرْفٍ لِتَكْتَشِفَهُ وَتَسْمَعَهُ.", ...T("في «تعلّم» اضغط على حرف لتكتشفه", "Dans « Apprendre », touche une lettre pour la découvrir et l'écouter.", "Tik in « Leren » op een letter om ze te ontdekken en te beluisteren.", "In « Learn », tap a letter to discover and hear it.", "En « Aprender », toca una letra para descubrirla y escucharla.") },
    { do: goTab("harakat"), sel: "#tab-btn-harakat", tap: true, audio: "tour_6", arLong: "ثُمَّ أَضِفِ الحَرَكَاتِ إِلَى الحُرُوفِ.", ...T("ثمّ أضف الحركات إلى الحروف", "Ensuite, ajoute les voyelles aux lettres.", "Voeg daarna de klinkers toe aan de letters.", "Then add the vowels to the letters.", "Después, añade las vocales a las letras.") },
    { sel: ".harakat-grid .harakat-tile:nth-child(3)", tap: true, audio: "tour_7", arLong: "اضْغَطْ عَلَى مُرَبَّعٍ لِتَسْمَعَ المَقْطَعَ بِصَوْتِ مُعَلِّمِكَ.", ...T("اضغط على مربّع لتسمع المقطع", "Touche une case pour entendre la syllabe, avec la voix de ton professeur.", "Tik op een vakje om de lettergreep te horen, met de stem van je leerkracht.", "Tap a box to hear the syllable, in your teacher's voice.", "Toca una casilla para oír la sílaba, con la voz de tu profesor.") },
    { sel: "#harakat-mic", audio: "tour_8", arLong: "سَجِّلْ صَوْتَكَ، وَقَارِنْهُ بِصَوْتِ المُعَلِّمِ.", ...T("سجّل صوتك وقارنه بصوت المعلم", "Enregistre-toi et compare ta voix avec celle de ton professeur.", "Neem jezelf op en vergelijk je stem met die van je leerkracht.", "Record yourself and compare your voice with your teacher's.", "Grábate y compara tu voz con la de tu profesor.") },
    { sel: "#harakat-series", audio: "tour_9", arLong: "اسْتَمِعْ إِلَى سَلَاسِلِ المَقَاطِعِ، وَكَوِّنْ كَلِمَاتِكَ بِنَفْسِكَ.", ...T("استمع إلى سلاسل المقاطع وكوّن كلماتك", "Écoute des séries de syllabes et compose tes propres mots.", "Beluister reeksen lettergrepen en maak je eigen woorden.", "Listen to syllable series and build your own words.", "Escucha series de sílabas y forma tus propias palabras.") },
    { do: goTab("quiz"), sel: "#tab-btn-quiz", tap: true, audio: "tour_10", arLong: "اخْتَبِرْ نَفْسَكَ، وَارْبَحِ الأَوْسِمَةَ.", ...T("اختبر نفسك واربح الأوسمة", "Teste-toi avec les quiz et gagne des badges.", "Test jezelf met de quizzen en verdien badges.", "Test yourself with quizzes and earn badges.", "Ponte a prueba y gana insignias.") },
    { do: goTab("quran"), sel: "#tab-btn-quran", tap: true, audio: "tour_11", arLong: "وَاحْفَظِ السُّوَرَ آيَةً بَعْدَ آيَةٍ.", ...T("واحفظ السور آيةً بعد آية", "Et mémorise les sourates, verset après verset.", "En leer de soera's uit je hoofd, vers na vers.", "And memorise the surahs, verse by verse.", "Y memoriza las suras, versículo a versículo.") },
    { do: goTab("learn"), sel: null, audio: "tour_12", arLong: "خَمْسَ عَشْرَةَ دَقِيقَةً كُلَّ يَوْمٍ، وَتُصْبِحُ بَطَلًا! هَيَّا نَبْدَأُ!", ...T("15 دقيقة كلّ يوم وتصبح بطلًا!", "15 minutes par jour, et tu deviendras un champion ! Allez, on commence !", "15 minuten per dag, en je wordt een kampioen! Kom, we beginnen!", "15 minutes a day, and you'll become a champion! Let's start!", "¡15 minutos al día y serás un campeón! ¡Vamos a empezar!") },
  ]},
  harakat: { icon: "🔤", title: T("الحركات", "Les voyelles (harakat)", "De klinkers (harakat)", "Vowels (harakat)", "Las vocales (harakat)"), steps: [
    { do: goTab("harakat"), sel: "#harakat-letter-strip", ...T("اختر حرفًا من الشريط", "Choisis une lettre dans la bande du haut.", "Kies een letter in de balk bovenaan.", "Choose a letter in the top strip.", "Elige una letra en la franja de arriba.") },
    { do: () => window.harakatSelectLetter?.(2), sel: "#harakat-big", ...T("تسمع الحرف مع حركته", "Tu entends la lettre avec sa voyelle.", "Je hoort de letter met haar klinker.", "You hear the letter with its vowel.", "Oyes la letra con su vocal.") },
    { sel: ".harakat-grid .harakat-tile:nth-child(2)", tap: true, ...T("الفتحة والضمّة والكسرة والسكون", "Fatha, damma, kasra, soukoun : touche chaque case.", "Fatha, damma, kasra, soekoen: tik op elk vakje.", "Fatha, damma, kasra, sukun: tap each box.", "Fatha, damma, kasra, sukún: toca cada casilla.") },
    { sel: "#harakat-positions", ...T("شاهد شكل الحرف في أوّل الكلمة ووسطها وآخرها", "Regarde la forme de la lettre au début, au milieu et à la fin du mot.", "Bekijk de vorm van de letter aan het begin, midden en einde van het woord.", "See the letter's shape at the start, middle and end of a word.", "Mira la forma de la letra al inicio, en medio y al final.") },
    { sel: "#harakat-mic", ...T("🎙️ سجّل ثم 🔁 قارن", "🎙️ Enregistre-toi, puis 🔁 compare.", "🎙️ Neem jezelf op en 🔁 vergelijk.", "🎙️ Record yourself, then 🔁 compare.", "🎙️ Grábate y luego 🔁 compara.") },
    { sel: "#harakat-series", ...T("سلسلة المقاطع: اختر السرعة واستمع", "Lecture en série : choisis la vitesse et écoute بَ بُ بِ، تَ تُ تِ…", "Reeks afspelen: kies het tempo en luister naar بَ بُ بِ، تَ تُ تِ…", "Syllable series: choose the speed and listen to بَ بُ بِ، تَ تُ تِ…", "Lectura en serie: elige la velocidad y escucha بَ بُ بِ، تَ تُ تِ…") },
    { do: () => tourComposeDemo(), sel: ".hk-word", ...T("كوّن كلمة: بَا + بُ = بَابُ", "Compose un mot : بَا + بُ = بَابُ (la porte).", "Maak een woord: بَا + بُ = بَابُ (de deur).", "Build a word: بَا + بُ = بَابُ (the door).", "Forma una palabra: بَا + بُ = بَابُ (la puerta).") },
    { sel: ".hk-word .hk-btn-main", tap: true, ...T("واستمع إلى الكلمة موصولة", "Et écoute le mot, lettres liées.", "En beluister het woord, met verbonden letters.", "And listen to the word, letters connected.", "Y escucha la palabra, con las letras ligadas.") },
  ]},
  quiz: { icon: "🎯", title: T("الاختبارات", "Les quiz", "De quizzen", "The quizzes", "Los cuestionarios"), steps: [
    { do: goTab("quiz"), sel: "#tab-quiz", ...T("اختر نوع الاختبار", "Choisis ton type de quiz.", "Kies je soort quiz.", "Choose your type of quiz.", "Elige tu tipo de cuestionario.") },
    { sel: "#quiz-mode-harakat", ...T("ما هذا المقطع؟ استمع واختر", "« Quelle syllabe entends-tu ? » : écoute et choisis la bonne réponse.", "« Welke lettergreep hoor je? »: luister en kies het juiste antwoord.", "« Which syllable do you hear? »: listen and choose.", "« ¿Qué sílaba oyes? »: escucha y elige.") },
    { sel: "#quiz-mode-harakat", ...T("ثلاثة مستويات ⭐ ⭐⭐ ⭐⭐⭐", "Trois niveaux ⭐ ⭐⭐ ⭐⭐⭐ : commence par le premier !", "Drie niveaus ⭐ ⭐⭐ ⭐⭐⭐: begin met het eerste!", "Three levels ⭐ ⭐⭐ ⭐⭐⭐: start with the first!", "Tres niveles ⭐ ⭐⭐ ⭐⭐⭐: ¡empieza por el primero!") },
    { sel: ".gb-chips", ...T("كلّ إجابة صحيحة تربحك نجومًا وأوسمة", "Chaque bonne réponse te rapporte des étoiles et des badges.", "Elk goed antwoord levert sterren en badges op.", "Every right answer earns stars and badges.", "Cada respuesta correcta te da estrellas e insignias.") },
  ]},
  quran: { icon: "🕌", title: T("القرآن", "Le Coran", "De Koran", "The Quran", "El Corán"), steps: [
    { do: goTab("quran"), sel: "#tab-quran", ...T("اختر سورة", "Choisis une sourate.", "Kies een soera.", "Choose a surah.", "Elige una sura.") },
    { sel: "#tab-quran", ...T("استمع إلى كلّ آية ثم ردّدها", "Écoute chaque verset, puis répète-le.", "Beluister elk vers en herhaal het.", "Listen to each verse, then repeat it.", "Escucha cada versículo y repítelo.") },
    { sel: "#tab-quran", ...T("ثمّ احفظها خطوة بخطوة", "Puis mémorise-la, étape par étape. 🎙️ Tu peux aussi t'enregistrer pour tes parents.", "Leer ze daarna stap voor stap uit je hoofd. 🎙️ Je kunt jezelf ook opnemen voor je ouders.", "Then memorise it, step by step. 🎙️ You can also record yourself for your parents.", "Luego memorízala paso a paso. 🎙️ También puedes grabarte para tus padres.") },
  ]},
  game: { icon: "🎮", title: T("مغامرة حروفي", "Hourouf Aventure", "Hourouf Avontuur", "Hourouf Adventure", "Aventura Hourouf"), steps: [
    { sel: ".gb-mascot", ...T("رفيقك يكبر مع كلّ مستوى", "Ton compagnon grandit à chaque niveau : 🥚 🐣 🐥 🦉 … 🦄", "Je maatje groeit bij elk niveau: 🥚 🐣 🐥 🦉 … 🦄", "Your buddy grows with each level: 🥚 🐣 🐥 🦉 … 🦄", "Tu compañero crece en cada nivel: 🥚 🐣 🐥 🦉 … 🦄") },
    { sel: ".gb-main", ...T("اجمع النجوم ⭐ لترتقي", "Gagne des étoiles ⭐ pour monter de niveau.", "Verdien sterren ⭐ om een niveau hoger te gaan.", "Earn stars ⭐ to level up.", "Gana estrellas ⭐ para subir de nivel.") },
    { sel: ".gb-goal", ...T("اجمع 30 نجمة كلّ يوم لتحافظ على شعلتك 🔥", "Gagne 30 ⭐ chaque jour pour garder ta flamme 🔥 allumée.", "Verdien elke dag 30 ⭐ om je vlam 🔥 brandend te houden.", "Earn 30 ⭐ every day to keep your flame 🔥 alive.", "Gana 30 ⭐ cada día para mantener tu llama 🔥.") },
    { sel: ".gb-challenge", ...T("تحدٍّ جديد كلّ يوم: +25 ⭐", "Un nouveau défi chaque jour : +25 ⭐.", "Elke dag een nieuwe uitdaging: +25 ⭐.", "A new challenge every day: +25 ⭐.", "Un reto nuevo cada día: +25 ⭐.") },
    { sel: ".gb-chips", ...T("اجمع كلّ الأوسمة 🏅", "Collectionne tous les badges 🏅.", "Verzamel alle badges 🏅.", "Collect all the badges 🏅.", "Colecciona todas las insignias 🏅.") },
  ]},
  parent: { icon: "👪", title: T("فضاء ولي الأمر", "L'espace parent", "De ouderruimte", "The parent space", "El espacio de padres"), steps: [
    { sel: null, ...T("مرحبًا! هذا فضاء متابعة طفلك", "Bienvenue ! Voici l'espace de suivi de votre enfant.", "Welkom! Dit is de opvolgingsruimte van uw kind.", "Welcome! This is your child's tracking space.", "¡Bienvenido! Este es el espacio de seguimiento de su hijo/a.") },
    { sel: "#parent-dashboard-content .summary-card", ...T("تقدّمه في الحروف والحركات والقرآن", "Sa progression : lettres, voyelles, Coran et quiz.", "Zijn/haar voortgang: letters, klinkers, Koran en quizzen.", "Their progress: letters, vowels, Quran and quizzes.", "Su progreso: letras, vocales, Corán y cuestionarios.") },
    { sel: ".p-game", ...T("مغامرته: المستوى والنجوم والأيام المتتالية", "Sa motivation : niveau, étoiles et jours d'entraînement de suite 🔥.", "Zijn/haar motivatie: niveau, sterren en oefendagen op rij 🔥.", "Their motivation: level, stars and days in a row 🔥.", "Su motivación: nivel, estrellas y días seguidos 🔥.") },
    { sel: "#parent-photo", ...T("أضف صورة طفلك", "Ajoutez la photo de votre enfant : il la verra entourée de fleurs.", "Voeg de foto van uw kind toe: het ziet ze omringd door bloemen.", "Add your child's photo: they will see it surrounded by flowers.", "Añada la foto de su hijo/a: la verá rodeada de flores.") },
    { sel: "#parent-recordings", ...T("استمع إلى تسجيلاته وأرسلها إلى المعلم", "Écoutez ses enregistrements et choisissez ceux à transmettre au professeur.", "Beluister zijn/haar opnames en kies welke u doorstuurt naar de leerkracht.", "Listen to their recordings and choose which to send to the teacher.", "Escuche sus grabaciones y elija cuáles enviar al profesor.") },
  ]},
};
// 🎬 Présentation guidée pour le directeur (démo et vrai compte : les zones absentes sont sautées)
const saTab = (name) => () => { const b = document.getElementById("sa-tab-btn-" + name.replace("sa-", "")); if (b) window.switchAdminTab(name, b); };
TOURS.director = { icon: "🏫", title: T("جولة المدير", "Présentation pour la direction", "Voorstelling voor de directie", "Presentation for the principal", "Presentación para la dirección"), steps: [
  { sel: null, ...T("مرحبًا! هذه حروفي في دقيقتين", "Bienvenue ! Voici حروفي en deux minutes : ce que vivent les élèves, et ce que voit l'école.", "Welkom! Dit is حروفي in twee minuten: wat de leerlingen beleven en wat de school ziet.", "Welcome! Here is حروفي in two minutes: what pupils experience, and what the school sees.", "¡Bienvenido! Esto es حروفي en dos minutos: lo que viven los alumnos y lo que ve la escuela.") },
  { sel: "#demo-news .demo-news-grid", ...T("ما يتعلّمه التلميذ", "Pour l'élève : les lettres, les voyelles avec la voix du professeur, la lecture de mots, le Coran verset par verset, et un jeu qui donne envie de revenir chaque jour.", "Voor de leerling: letters, klinkers met de stem van de leerkracht, woorden lezen, de Koran vers na vers, en een spel dat elke dag doet terugkomen.", "For the pupil: letters, vowels in the teacher's voice, reading words, the Quran verse by verse, and a game that brings them back every day.", "Para el alumno: letras, vocales con la voz del profesor, lectura de palabras, el Corán versículo a versículo y un juego que invita a volver cada día.") },
  { do: saTab("sa-stats"), sel: "#sa-summary", ...T("نظرة عامّة على المدرسة", "Les statistiques donnent la vue d'ensemble de l'école : élèves, progression des lettres, quiz, Coran et voyelles.", "De statistieken geven een overzicht van de school: leerlingen, voortgang van de letters, quizzen, Koran en klinkers.", "The statistics give an overview of the school: pupils, letter progress, quizzes, Quran and vowels.", "Las estadísticas dan una visión general de la escuela: alumnos, progreso de letras, cuestionarios, Corán y vocales.") },
  { sel: "#chart-letters-hard", ...T("الحروف الصعبة", "Ce graphique montre les lettres qui posent le plus de difficultés, pour savoir quoi revoir en classe.", "Deze grafiek toont de moeilijkste letters, zodat u weet wat in de klas herhaald moet worden.", "This chart shows the hardest letters, so you know what to review in class.", "Este gráfico muestra las letras más difíciles, para saber qué repasar en clase.") },
  { sel: "#chart-classes-quran", ...T("القرآن حسب القسم", "Ici, la mémorisation du Coran, classe par classe.", "Hier: het memoriseren van de Koran, klas per klas.", "Here: Quran memorisation, class by class.", "Aquí: la memorización del Corán, clase por clase.") },
  { sel: "#sa-tbody tr:first-child .qn-open", ...T("أسماء السور المحفوظة", "Pour chaque élève, un clic affiche les noms des sourates qu'il a mémorisées.", "Per leerling toont één klik de namen van de soera's die hij of zij kent.", "For each pupil, one click shows the names of the surahs they have memorised.", "Para cada alumno, un clic muestra los nombres de las suras que ha memorizado.") },
  { do: saTab("sa-settings"), sel: ".sa-qr", ...T("رمز QR للمدرسة", "Le QR code de l'école : les familles le scannent, et l'appli s'ouvre avec le code déjà rempli. On peut l'imprimer en affiche.", "De QR-code van de school: gezinnen scannen hem en de app opent met de code al ingevuld. U kunt hem als affiche afdrukken.", "The school QR code: families scan it and the app opens with the code filled in. It can be printed as a poster.", "El código QR de la escuela: las familias lo escanean y la app se abre con el código ya puesto. Se puede imprimir como cartel.") },
  { do: saTab("sa-stats"), sel: "#demo-news .demo-langs", ...T("أربع لغات بجانب العربية", "L'arabe reste toujours affiché ; à côté, l'école choisit le français, le néerlandais, l'anglais ou l'espagnol.", "Het Arabisch blijft altijd zichtbaar; daarnaast kiest de school Frans, Nederlands, Engels of Spaans.", "Arabic is always shown; alongside it, the school chooses French, Dutch, English or Spanish.", "El árabe siempre se muestra; a su lado, la escuela elige francés, neerlandés, inglés o español.") },
  { sel: null, ...T("المساعد ❓ في كلّ شاشة", "Sur chaque écran, le bouton ❓ explique quoi faire et présente les nouveautés, aux élèves, aux parents et aux professeurs.", "Op elk scherm legt de knop ❓ uit wat te doen en toont het nieuws, voor leerlingen, ouders en leerkrachten.", "On every screen, the ❓ button explains what to do and shows what's new, for pupils, parents and teachers.", "En cada pantalla, el botón ❓ explica qué hacer y muestra las novedades, para alumnos, padres y profesores.") },
  { sel: "#demo-news .demo-try-btn", ...T("جرّب فضاء التلميذ", "Et maintenant, essayez vous-même l'espace élève : une visite animée vous y attend.", "Probeer nu zelf het leerlingenportaal: er wacht een geanimeerde rondleiding.", "Now try the pupil space yourself: an animated tour is waiting for you.", "Ahora pruebe usted mismo el espacio del alumno: le espera una visita animada.") },
]};
[
  "مرحبًا! هذه حروفي في دقيقتين: ما يعيشه التلاميذ، وما تراه المدرسة.",
  "للتلميذ: الحروف، والحركات بصوت معلّمه، وقراءة الكلمات، والقرآن آيةً بعد آية، ولعبة تشجّعه على العودة كلّ يوم.",
  "تعطي الإحصائيات نظرة شاملة على المدرسة: التلاميذ، وتقدّم الحروف، والاختبارات، والقرآن، والحركات.",
  "يبيّن هذا الرسم الحروف الأكثر صعوبة، لنعرف ما يجب مراجعته في القسم.",
  "وهنا حفظ القرآن، قسمًا بعد قسم.",
  "لكلّ تلميذ، تُظهر نقرة واحدة أسماء السور التي حفظها.",
  "رمز QR الخاصّ بالمدرسة: تمسحه الأسر بالهاتف فيُفتح التطبيق ورمز المدرسة مكتوب. ويمكن طباعته على ملصق.",
  "تبقى العربية ظاهرة دائمًا، وتختار المدرسة بجانبها الفرنسية أو الهولندية أو الإنجليزية أو الإسبانية.",
  "في كلّ شاشة، يشرح زرّ ❓ ما يجب فعله ويعرض الجديد، للتلاميذ والأولياء والمعلّمين.",
  "والآن جرّبوا بأنفسكم فضاء التلميذ: تنتظركم جولة متحرّكة.",
].forEach((t, i) => { TOURS.director.steps[i].arLong = t; });

// 👨‍👩‍👧 Visite « Bien démarrer » pour le parent d'une famille (dans toutes les langues).
// Elle démarre toute seule à la première connexion de la famille, puis reste disponible dans ❓.
TOURS.family = { icon: "👨‍👩‍👧", title: T("كيف أبدأ مع أبنائي؟", "Bien démarrer avec vos enfants", "Goed beginnen met uw kinderen", "Getting started with your children", "Empezar bien con sus hijos"), steps: [
  { sel: null, ...T("مرحبًا بكم في حروفي!", "Bienvenue dans حروفي ! En quelques étapes, je vous montre comment préparer l'espace de vos enfants et suivre leurs progrès.", "Welkom bij حروفي! In een paar stappen laat ik zien hoe u de ruimte van uw kinderen klaarmaakt en hun voortgang volgt.", "Welcome to حروفي! In a few steps, I will show you how to set up your children's space and follow their progress.", "¡Bienvenido a حروفي! En unos pasos le muestro cómo preparar el espacio de sus hijos y seguir su progreso.") },
  { do: saTab("sa-classes"), sel: "#sa-class-name", ...T("1. أنشئوا مجموعة", "Étape 1 : créez un groupe, par exemple « Mes enfants ». Écrivez son nom ici, puis touchez « Ajouter ».", "Stap 1: maak een groep aan, bijvoorbeeld « Mijn kinderen ». Schrijf de naam hier en tik op « Toevoegen ».", "Step 1: create a group, for example « My children ». Type its name here, then tap « Add ».", "Paso 1: cree un grupo, por ejemplo « Mis hijos ». Escriba su nombre aquí y toque « Añadir ».") },
  { do: saTab("sa-classes"), sel: ".school-card .btn-sm-add, #sa-class-name", tap: true, ...T("2. افتحوا قائمة المجموعة", "Étape 2 : touchez le bouton 👥 du groupe : la liste de vos enfants s'ouvre.", "Stap 2: tik op de knop 👥 van de groep: de lijst van uw kinderen gaat open.", "Step 2: tap the group's 👥 button: your children's list opens.", "Paso 2: toque el botón 👥 del grupo: se abre la lista de sus hijos.") },
  { do: () => tourTypeDemo("stu-firstname", "Yasmine"), sel: "#stu-firstname, #sa-class-name", ...T("أضيفوا كلّ طفل", "Écrivez le prénom ici, le nom à côté, puis touchez « Ajouter ». Faites-le pour chaque enfant : chacun reçoit un code élève et un code parent.", "Typ hier de voornaam, de achternaam ernaast, en tik op « Toevoegen ». Doe dat voor elk kind: elk kind krijgt een leerlingcode en een oudercode.", "Type the first name here, the last name next to it, then tap « Add ». Do this for each child: each one gets a pupil code and a parent code.", "Escriba aquí el nombre, el apellido al lado, y toque « Añadir ». Hágalo con cada hijo: cada uno recibe un código de alumno y un código de padres.") },
  { do: () => tourTypeDemo(null), sel: "#sa-students-list table, .school-card .code-badge, #sa-class-name", ...T("3. رموز أبنائكم", "Étape 3 : voici les codes de chaque enfant. Le code élève est pour l'enfant, le code parent pour vous. Le code du groupe se trouve en haut, sur la carte du groupe.", "Stap 3: dit zijn de codes van elk kind. De leerlingcode is voor het kind, de oudercode voor u. De groepscode staat bovenaan, op de kaart van de groep.", "Step 3: here are each child's codes. The pupil code is for the child, the parent code is for you. The group code is at the top, on the group card.", "Paso 3: aquí están los códigos de cada hijo. El código de alumno es para el niño, el de padres para usted. El código del grupo está arriba, en la tarjeta del grupo.") },
  { do: saTab("sa-settings"), sel: ".sa-qr, #sa-school-code-display", ...T("4. رمز العائلة ورمز QR", "Étape 4 : le code de la famille et son QR code. Sur la tablette ou le téléphone de l'enfant, scannez ce QR code : l'appli s'ouvre avec le code déjà rempli.", "Stap 4: de gezinscode en de QR-code. Scan deze QR-code met de tablet of telefoon van uw kind: de app opent met de code al ingevuld.", "Step 4: the family code and its QR code. Scan this QR code with your child's tablet or phone: the app opens with the code already filled in.", "Paso 4: el código de la familia y su código QR. Escanéelo con la tableta o el teléfono de su hijo: la app se abre con el código ya puesto.") },
  { sel: "#btn-choose-logo", ...T("5. صورة العائلة", "Étape 5 : ajoutez une photo de famille. Elle apparaît en grand, avec un son de surprise, quand votre enfant entre le code.", "Stap 5: voeg een gezinsfoto toe. Die verschijnt groot, met een verrassingsgeluid, wanneer uw kind de code invoert.", "Step 5: add a family photo. It appears large, with a surprise sound, when your child enters the code.", "Paso 5: añada una foto de familia. Aparece en grande, con un sonido sorpresa, cuando su hijo introduce el código.") },
  { sel: "#btn-family-teach", ...T("6. تمارين ومتابعة", "Étape 6 : avec ce bouton, vous jouez le rôle du professeur. Vous créez des exercices, vous écoutez les enregistrements de vos enfants et vous corrigez leurs travaux.", "Stap 6: met deze knop speelt u de rol van leerkracht. U maakt oefeningen, beluistert de opnames van uw kinderen en verbetert hun werk.", "Step 6: with this button, you play the teacher's role. You create exercises, listen to your children's recordings and correct their work.", "Paso 6: con este botón, usted hace de profesor. Crea ejercicios, escucha las grabaciones de sus hijos y corrige sus trabajos.") },
  { do: saTab("sa-stats"), sel: "#sa-summary", ...T("7. تابعوا التقدّم", "Étape 7 : dans les statistiques, suivez les progrès de chaque enfant : lettres, voyelles, quiz et sourates mémorisées.", "Stap 7: volg in de statistieken de voortgang van elk kind: letters, klinkers, quizzen en gememoriseerde soera's.", "Step 7: in the statistics, follow each child's progress: letters, vowels, quizzes and memorised surahs.", "Paso 7: en las estadísticas, siga el progreso de cada hijo: letras, vocales, cuestionarios y suras memorizadas.") },
  { sel: null, ...T("نصيحة: ضعوا حروفي على الشاشة", "Conseil : sur le téléphone ou la tablette de l'enfant, ouvrez le menu du navigateur et choisissez « Ajouter à l'écran d'accueil ». L'icône حروفي s'y installe comme une application.", "Tip: open op de telefoon of tablet van uw kind het menu van de browser en kies « Toevoegen aan startscherm ». Het icoon حروفي komt er als een app.", "Tip: on your child's phone or tablet, open the browser menu and choose « Add to Home screen ». The حروفي icon appears like an app.", "Consejo: en el teléfono o la tableta de su hijo, abra el menú del navegador y elija « Añadir a pantalla de inicio ». El icono حروفي aparece como una aplicación.") },
  { do: saTab("sa-classes"), sel: null, ...T("زرّ ❓ في كلّ وقت", "À tout moment, le bouton ❓ vous aide et vous permet de revoir cette visite. Quinze minutes par jour suffisent : bon apprentissage !", "De knop ❓ helpt u op elk moment en laat u deze rondleiding opnieuw bekijken. Vijftien minuten per dag volstaan: veel leerplezier!", "At any time, the ❓ button helps you and lets you replay this tour. Fifteen minutes a day is enough: happy learning!", "En cualquier momento, el botón ❓ le ayuda y le permite volver a ver esta visita. Quince minutos al día bastan: ¡buen aprendizaje!") },
]};
[
  "مرحبًا بكم في حروفي! في خطوات قليلة، أريكم كيف تهيّئون فضاء أبنائكم وتتابعون تقدّمهم.",
  "الخطوة الأولى: أنشئوا مجموعة، مثلًا «أبنائي». اكتبوا اسمها هنا، ثمّ اضغطوا «إضافة».",
  "الخطوة الثانية: اضغطوا زرّ المجموعة، فتُفتح قائمة أبنائكم.",
  "اكتبوا الاسم الأول هنا واللقب بجانبه، ثمّ اضغطوا «إضافة». افعلوا ذلك لكلّ طفل، فيحصل كلّ واحد على رمز التلميذ ورمز الوليّ.",
  "الخطوة الثالثة: هذه رموز كلّ طفل. رمز التلميذ للطفل، ورمز الوليّ لكم. ورمز المجموعة في الأعلى، على بطاقة المجموعة.",
  "الخطوة الرابعة: رمز العائلة ورمز QR. امسحوه بلوحة الطفل أو هاتفه، فيُفتح التطبيق والرمز مكتوب.",
  "الخطوة الخامسة: أضيفوا صورة للعائلة. تظهر كبيرة مع صوت مفاجأة عندما يكتب طفلكم الرمز.",
  "الخطوة السادسة: بهذا الزرّ تقومون بدور المعلّم. تنشئون التمارين، وتستمعون إلى تسجيلات أبنائكم، وتصحّحون أعمالهم.",
  "الخطوة السابعة: في الإحصائيات، تابعوا تقدّم كلّ طفل في الحروف والحركات والاختبارات والسور المحفوظة.",
  "نصيحة: على هاتف الطفل أو لوحته، افتحوا قائمة المتصفّح واختاروا «إضافة إلى الشاشة الرئيسية»، فتظهر أيقونة حروفي كتطبيق.",
  "زرّ علامة الاستفهام يساعدكم في كلّ وقت، ويمكنكم به إعادة هذه الجولة. خمس عشرة دقيقة في اليوم تكفي. تعلّمًا موفّقًا!",
].forEach((t, i) => { TOURS.family.steps[i].arLong = t; });
// Petite démonstration d'écriture dans un champ (on anime seulement le texte d'exemple, rien n'est enregistré)
let _tourTypeTimer = null;
function tourTypeDemo(id, word) {
    clearInterval(_tourTypeTimer);
    document.querySelectorAll("[data-tour-ph]").forEach(el => { el.placeholder = el.dataset.tourPh; delete el.dataset.tourPh; el.classList.remove("tour-typing"); });
    if (!id) return;
    const el = document.getElementById(id); if (!el) return;
    el.dataset.tourPh = el.placeholder; el.classList.add("tour-typing");
    let i = 0;
    _tourTypeTimer = setInterval(() => { el.placeholder = word.slice(0, ++i) + (i % 2 ? "|" : ""); if (i > word.length + 6) i = 0; }, 260);
}
// Lancement automatique, une seule fois par famille et par appareil
function familyTourAutoStart() {
  if (isDemoMode || currentOrgType !== "family" || currentRole !== "schooladmin" || !currentSchoolId) return;
  const k = "hourouf_famtour_" + currentSchoolId;
  try { if (localStorage.getItem(k)) return; localStorage.setItem(k, "1"); } catch (e) { return; }
  setTimeout(() => { if (currentRole === "schooladmin" && !_tour) startTour("family"); }, 1500);
}
Object.assign(DYNAMIC_I18N, {
  allClasses:   { fr:"Toutes les classes", nl:"Alle klassen", en:"All classes", es:"Todas las clases" },
  assignTo:     { fr:"Pour qui est cet exercice ?", nl:"Voor wie is deze oefening?", en:"Who is this exercise for?", es:"¿Para quién es este ejercicio?" },
  selAll:       { fr:"Tous", nl:"Iedereen", en:"All", es:"Todos" },
  selNone:      { fr:"Aucun", nl:"Niemand", en:"None", es:"Ninguno" },
  wholeClass:   { fr:"Toute la classe", nl:"De hele klas", en:"The whole class", es:"Toda la clase" },
  allChildren:  { fr:"Tous mes enfants", nl:"Al mijn kinderen", en:"All my children", es:"Todos mis hijos" },
  pickLetter:   { fr:"Choisir une lettre", nl:"Kies een letter", en:"Choose a letter", es:"Elige una letra" },
  famNeedClass: { fr:"Ajoutez d'abord un groupe (classe) et vos enfants dans l'onglet Classes", nl:"Voeg eerst een groep (klas) en uw kinderen toe in het tabblad Klassen", en:"First add a group (class) and your children in the Classes tab", es:"Primero añada un grupo (clase) y sus hijos en la pestaña Clases" },
  ayahsWord:    { fr:"versets", nl:"verzen", en:"verses", es:"versículos" },
  verseWord:    { fr:"Verset", nl:"Vers", en:"Verse", es:"Versículo" },
  qMeaning:     { fr:"Que veut dire ce verset ?", nl:"Wat betekent het?", en:"What does it mean?", es:"¿Qué significa?" },
  qRepeat:      { fr:"Répéter", nl:"Herhalen", en:"Repeat", es:"Repetir" },
  qListen:      { fr:"Écouter", nl:"Luisteren", en:"Listen", es:"Escuchar" },
  qRecord:      { fr:"M'enregistrer", nl:"Opnemen", en:"Record", es:"Grabar" },
  qGoMemorize:  { fr:"Passer à la mémorisation", nl:"Ga naar onthouden", en:"Go to memorizing", es:"Pasar a memorizar" },
  qMemorizeWord:{ fr:"Mémoriser", nl:"Onthouden", en:"Memorize", es:"Memorizar" },
  qMemorizedDone:{ fr:"Mémorisé !", nl:"Onthouden!", en:"Memorized!", es:"¡Memorizado!" },
  qMarkMemorized:{ fr:"Je le connais par cœur", nl:"Ik ken het uit mijn hoofd", en:"I know it by heart", es:"Me lo sé de memoria" },
  qTestYourself:{ fr:"Teste ta mémoire", nl:"Test je geheugen", en:"Test your memory", es:"Pon a prueba tu memoria" },
  qCorrect:     { fr:"Correct !", nl:"Juist!", en:"Correct!", es:"¡Correcto!" },
  qRightAnswer: { fr:"La bonne réponse :", nl:"Het juiste antwoord:", en:"The right answer:", es:"La respuesta correcta:" },
  logoSaved:    { fr:"Logo enregistré !", nl:"Logo opgeslagen!", en:"Logo saved!", es:"¡Logo guardado!" },
  saveError:    { fr:"Erreur lors de l'enregistrement.", nl:"Fout bij opslaan.", en:"Error while saving.", es:"Error al guardar." },
  badImage:     { fr:"Image invalide.", nl:"Ongeldige afbeelding.", en:"Invalid image.", es:"Imagen no válida." },
  quizOther:    { fr:"ou choisis un autre exercice", nl:"of kies een andere oefening", en:"or choose another exercise", es:"o elige otro ejercicio" },
  soundSaved:   { fr:"Enregistré", nl:"Opgeslagen", en:"Saved", es:"Guardado" },
  pupilsWord:   { fr:"élève(s)", nl:"leerling(en)", en:"pupil(s)", es:"alumno(s)" },
  pupilsTitle:  { fr:"Élèves", nl:"Leerlingen", en:"Pupils", es:"Alumnos" },
  codeForPupils:{ fr:"Code à donner aux élèves", nl:"Code voor de leerlingen", en:"Code to give to the pupils", es:"Código para los alumnos" },
  thFullName:   { fr:"Prénom + Nom", nl:"Voornaam + achternaam", en:"First + last name", es:"Nombre + apellido" },
  thPupilCode:  { fr:"Code élève", nl:"Leerlingcode", en:"Pupil code", es:"Código alumno" },
  thParentCode: { fr:"Code parent", nl:"Oudercode", en:"Parent code", es:"Código padres" },
  pupilsFooter: { fr:"élève(s) inscrit(s) — le code élève et le code parent sont différents, communiquez chacun à la bonne personne", nl:"ingeschreven leerling(en) — de leerlingcode en de oudercode zijn verschillend, geef elke code aan de juiste persoon", en:"pupil(s) registered — the pupil code and the parent code are different, give each one to the right person", es:"alumno(s) inscrito(s) — el código del alumno y el de los padres son distintos, entregue cada uno a la persona correcta" },
  btnGenerate:  { fr:"Générer", nl:"Aanmaken", en:"Generate", es:"Generar" },
  noFileChosen: { fr:"Aucun fichier choisi", nl:"Geen bestand gekozen", en:"No file chosen", es:"Ningún archivo elegido" },
  famPlan: { fr:"Formule famille (enfants)", nl:"Gezinsformule (kinderen)", en:"Family plan (children)", es:"Fórmula familiar (niños)" },
  statQuranAvg: { fr:"Coran moyen", nl:"Koran gemiddeld", en:"Quran average", es:"Corán promedio" },
  tourHelp:  { fr:"Comment ça marche ?", nl:"Hoe werkt het?", en:"How does it work?", es:"¿Cómo funciona?" },
  tourPick:  { fr:"Choisis une visite", nl:"Kies een rondleiding", en:"Choose a tour", es:"Elige una visita" },
  tourSkip:  { fr:"Passer", nl:"Overslaan", en:"Skip", es:"Saltar" },
  tourEnd:   { fr:"Terminé !", nl:"Klaar!", en:"Done!", es:"¡Terminado!" },
  tourVoice: { fr:"Voix", nl:"Stem", en:"Voice", es:"Voz" },
});

let _tour = null; // { steps, i, paused, token }
window._tourRunning = false;
// Sous-titre : la langue choisie ; sans langue (arabe seul), l'explication arabe complète si elle existe
// La présentation parle ARABE par défaut ; la langue de l'école reste au choix (bouton 🗣️), mémorisé sur l'appareil
const tourLangPref = () => { try { const v = localStorage.getItem("hourouf_tour_lang"); return v && v !== "ar" && v === currentUILang ? v : "ar"; } catch (e) { return "ar"; } };
const tourSpokenLang = () => (_tour?.lang && _tour.lang !== "ar" && _tour.lang === currentUILang) ? _tour.lang : "ar";
const tourTxt = s => tourSpokenLang() === "ar" ? (s.arLong || null) : (s.tr[tourSpokenLang()] || null);
function tourFillText(step) {
  const o = tourEls(), lang = tourSpokenLang();
  o.querySelector(".tour-ar").textContent = step.ar;
  const trEl = o.querySelector(".tour-tr"); trEl.textContent = tourTxt(step) || ""; trEl.dir = "auto";
  // Voix arabe + langue de l'école : la traduction s'affiche en petit, pour le parent qui ne lit pas l'arabe
  const t2 = o.querySelector(".tour-tr2");
  if (t2) { t2.textContent = (lang === "ar" && currentUILang && step.tr[currentUILang]) ? step.tr[currentUILang] : ""; t2.dir = "ltr"; }
  const lb = o.querySelector(".tour-lang");
  if (lb) { lb.classList.toggle("hidden", !currentUILang); lb.innerHTML = `🗣️ ${lang === "ar" ? "عربي" : lang.toUpperCase()}`; lb.title = lang === "ar" ? (currentUILang || "").toUpperCase() : "العربية"; }
}

function tourComposeDemo() {
  hkSeriesStop();
  hkSeries.letters = "compose"; hkSeries.composed = [{ i: 1, key: "mad_alif" }, { i: 1, key: "damma" }];
  renderHarakatSeries();
}
let _tourAudio = null;
function tourPlayRecording(step) {
  return new Promise(resolve => {
    if (!step.audio || tourSpokenLang() !== "ar" || !_tour?.voice) return resolve(false);
    const a = new Audio(`sons/tour/${step.audio}.mp3`); _tourAudio = a;
    let ok = false;
    a.onplaying = () => { ok = true; };
    a.onended = () => setTimeout(() => resolve(true), 700);
    a.onerror = () => resolve(false);           // pas encore enregistré : voix de l'appareil
    a.play().catch(() => resolve(false));
    setTimeout(() => { if (!ok) { try { a.pause(); } catch (e) {} resolve(false); } }, 2500);
  });
}
function tourStopRecording() { if (_tourAudio) { try { _tourAudio.pause(); } catch (e) {} _tourAudio = null; } }
async function tourSpeak(step) {
  const tok = _tour?.token;
  if (await tourPlayRecording(step)) return;
  if (!_tour || tok !== _tour.token) return;
  return tourSpeakTTS(step);
}
function tourSpeakTTS(step) {
  return new Promise(resolve => {
    const syn = window.speechSynthesis;
    const text = tourSpokenLang() === "ar" ? (step.arLong || step.ar) : (tourTxt(step) || step.ar);
    const words = text.split(/\s+/).length;
    const minMs = 1800 + words * 380; // temps de lecture des sous-titres, même sans voix
    if (!syn || !_tour.voice) return setTimeout(resolve, minMs);
    const lang = tourSpokenLang();
    const voices = syn.getVoices().filter(v => v.lang && v.lang.toLowerCase().startsWith(lang));
    const v = lang === "ar" ? bestArabicVoice() : (voices.find(x => /natural|online|google/i.test(x.name)) || voices[0]);
    // Pas de voix pour cette langue dans ce navigateur (cas fréquent de l'arabe dans Chrome) : on le dit, une fois
    const nv = document.querySelector("#tour-overlay .tour-novoice");
    if (nv) {
        const noVoice = !v && syn.getVoices().length > 0;
        nv.classList.toggle("hidden", !noVoice);
        if (noVoice) nv.innerHTML = lang === "ar"
            ? `🔇 لا يوجد صوت عربي في هذا المتصفّح — افتحوا التطبيق في <b>Microsoft Edge</b> أو على الهاتف لسماع الشرح<br><bdi dir="ltr">Pas de voix arabe dans ce navigateur : ouvrez l'appli dans Microsoft Edge ou sur un téléphone.</bdi>`
            : `🔇 <bdi dir="auto">${({ fr:"Pas de voix pour cette langue dans ce navigateur : essayez Microsoft Edge.", nl:"Geen stem voor deze taal in deze browser: probeer Microsoft Edge.", en:"No voice for this language in this browser: try Microsoft Edge.", es:"No hay voz para este idioma en este navegador: pruebe Microsoft Edge." })[lang] || ""}</bdi>`;
    }
    if (!v) return setTimeout(resolve, minMs);
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v; u.lang = v.lang; u.rate = 0.95;
    const start = Date.now();
    const done = () => setTimeout(resolve, Math.max(0, Math.min(minMs, 2500) - (Date.now() - start)) + 500);
    u.onend = done; u.onerror = done;
    syn.cancel(); syn.speak(u);
    setTimeout(resolve, minMs + 8000); // filet de sécurité
  });
}
function tourEls() {
  let o = document.getElementById("tour-overlay");
  if (o) return o;
  o = document.createElement("div");
  o.id = "tour-overlay";
  o.innerHTML = `<div class="tour-spot"></div><div class="tour-finger">👆</div>
    <div class="tour-card">
      <div class="tour-progress"><span></span></div>
      <div class="tour-ar"></div><div class="tour-tr"></div><div class="tour-tr2"></div>
      <div class="tour-novoice hidden"></div>
      <div class="tour-ctrl">
        <button onclick="tourPrev()">⏮</button>
        <button class="tour-pp" onclick="tourTogglePause()">⏸</button>
        <button onclick="tourNext()">⏭</button>
        <button class="tour-voice" onclick="tourToggleVoice()">🔊</button>
        <button class="tour-lang hidden" onclick="tourToggleLang()">🗣️ عربي</button>
        <button class="tour-close" onclick="tourStop()">✕ ${bi("تخطّي", "tourSkip")}</button>
      </div>
    </div>`;
  document.body.appendChild(o);
  return o;
}
function tourPlace(el) {
  const o = tourEls(), spot = o.querySelector(".tour-spot"), finger = o.querySelector(".tour-finger");
  if (!el) { spot.style.cssText = "left:50%;top:40%;width:0;height:0"; finger.style.opacity = 0; return null; }
  const r = el.getBoundingClientRect(), pad = 8;
  const h = Math.min(r.height, window.innerHeight * 0.55);
  spot.style.cssText = `left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${h + pad * 2}px`;
  finger.style.opacity = 1;
  finger.style.left = (r.left + Math.min(r.width / 2, 60)) + "px";
  finger.style.top = (r.top + Math.min(h / 2, 40)) + "px";
  // La carte de sous-titres se met là où elle ne cache pas la zone éclairée
  o.querySelector(".tour-card").classList.toggle("top", r.top + h / 2 > window.innerHeight * 0.55);
  return r;
}
async function tourRunStep(token) {
  const t = _tour, step = t.steps[t.i], o = tourEls();
  if (step.do) { try { step.do(); } catch (e) {} await new Promise(r => setTimeout(r, 450)); }
  if (token !== t.token) return;
  let el = null;
  if (step.sel) for (const s of step.sel.split(",")) { el = document.querySelector(s.trim()); if (el && el.offsetParent !== null) break; el = null; }
  if (step.sel && !el) { tourNext(); return; } // zone absente (ex. option non activée) : on passe
  if (el) { el.scrollIntoView({ block: "center", behavior: "smooth" }); await new Promise(r => setTimeout(r, 450)); }
  if (token !== t.token) return;
  tourPlace(el);
  tourFillText(step);
  o.querySelector(".tour-progress span").style.width = ((t.i + 1) / t.steps.length * 100) + "%";
  const card = o.querySelector(".tour-card"); card.classList.remove("in"); void card.offsetWidth; card.classList.add("in");
  if (step.tap && el) {
    await new Promise(r => setTimeout(r, 700));
    if (token !== t.token) return;
    const f = o.querySelector(".tour-finger"); f.classList.remove("tap"); void f.offsetWidth; f.classList.add("tap");
    await new Promise(r => setTimeout(r, 250));
    el.click();
  }
  await tourSpeak(step);
  if (token !== t.token || t.paused) return;
  tourNext();
}
window.startTour = (key) => {
  const def = TOURS[key]; if (!def) return;
  document.querySelectorAll(".tour-menu-bg").forEach(m => m.remove());
  tourStop(true);
  _tour = { key, steps: def.steps, i: 0, paused: false, token: 0, voice: true, lang: tourLangPref() };
  window._tourRunning = true;
  document.body.classList.add("tour-on");
  tourEls();
  tourRunStep(++_tour.token);
};
window.tourNext = () => {
  if (!_tour) return;
  window.speechSynthesis?.cancel(); tourStopRecording();
  if (_tour.i >= _tour.steps.length - 1) { tourFinish(); return; }
  _tour.i++; _tour.paused = false; tourSyncPause();
  tourRunStep(++_tour.token);
};
window.tourPrev = () => {
  if (!_tour) return;
  window.speechSynthesis?.cancel(); tourStopRecording();
  _tour.i = Math.max(0, _tour.i - 1); _tour.paused = false; tourSyncPause();
  tourRunStep(++_tour.token);
};
window.tourTogglePause = () => {
  if (!_tour) return;
  _tour.paused = !_tour.paused; tourSyncPause();
  if (_tour.paused) { _tour.token++; window.speechSynthesis?.cancel(); tourStopRecording(); }
  else tourRunStep(++_tour.token);
};
window.tourToggleVoice = () => {
  if (!_tour) return;
  _tour.voice = !_tour.voice;
  if (!_tour.voice) { window.speechSynthesis?.cancel(); tourStopRecording(); }
  const b = document.querySelector("#tour-overlay .tour-voice"); if (b) b.textContent = _tour.voice ? "🔊" : "🔇";
};
// 🗣️ Arabe ⇄ langue de l'école : on relit tout de suite l'écran en cours dans l'autre langue
window.tourToggleLang = async () => {
  if (!_tour || !currentUILang) return;
  _tour.lang = tourSpokenLang() === "ar" ? currentUILang : "ar";
  try { localStorage.setItem("hourouf_tour_lang", _tour.lang); } catch (e) {}
  window.speechSynthesis?.cancel(); tourStopRecording();
  const token = ++_tour.token, step = _tour.steps[_tour.i];
  tourFillText(step);
  if (_tour.paused) return;
  await tourSpeak(step);
  if (_tour && token === _tour.token && !_tour.paused) tourNext();
};
function tourSyncPause() { const b = document.querySelector("#tour-overlay .tour-pp"); if (b) b.textContent = _tour?.paused ? "▶️" : "⏸"; }
function tourCleanup() {
  window.speechSynthesis?.cancel(); tourStopRecording();
  try { hkSeriesStop(); hkStopChain(); stopCurrentQuranAudio(); } catch (e) {}
  if (typeof hkSeries !== "undefined" && _tour?.key && hkSeries.letters === "compose" && hkSeries.composed.length === 2 && hkSeries.composed[0].key === "mad_alif") {
    hkSeries.composed = []; hkSeries.letters = "current";
    try { renderHarakatSeries(); } catch (e) {}
  }
  document.getElementById("tour-overlay")?.remove();
  document.body.classList.remove("tour-on");
  window._tourRunning = false;
}
window.tourStop = (silent) => { try { tourTypeDemo(null); } catch (e) {} if (!_tour) return; _tour.token++; tourCleanup(); _tour = null; };
function tourFinish() {
  const key = _tour?.key;
  tourStop();
  if (key === "parent" || key === "director" || key === "family") return;
  if (window._game) { window._game.toursSeen = [...new Set([...(window._game.toursSeen || []), key])]; gameSave(); }
  gameConfetti(); gameSay?.("🎉 " + bi("انتهت الجولة!", "tourEnd"));
}
// Menu des visites (bouton 🎬)
window.openTourMenu = (parent) => {
  const keys = parent ? ["parent"] : ["general", "harakat", "quiz", "quran", "game"];
  if (keys.length === 1) { startTour(keys[0]); return; }
  const m = document.createElement("div");
  m.className = "gb-modal-bg tour-menu-bg";
  m.onclick = e => { if (e.target === m) m.remove(); };
  m.innerHTML = `<div class="gb-modal gb-sheet"><h2>🎬 ${bi("كيف تعمل؟", "tourHelp")}</h2><p>${bi("اختر جولة", "tourPick")}</p>
    <div class="tour-list">${keys.map(k => { const d = TOURS[k], seen = (window._game?.toursSeen || []).includes(k);
      return `<button class="tour-item" onclick="startTour('${k}')"><span>${d.icon}</span><span>${gTr(d.title.ar, d.title.tr)}</span><span>${seen ? "✅" : "▶️"}</span></button>`; }).join("")}</div>
    <button class="btn-secondary" onclick="this.closest('.gb-modal-bg').remove()">✕</button></div>`;
  document.body.appendChild(m);
};
// Première connexion d'un élève : la visite générale démarre toute seule (une seule fois)
function tourAutoStart() {
  if (currentRole !== "student" || !window._game || (window._game.toursSeen || []).includes("general")) return;
  setTimeout(() => { if (currentRole === "student" && !_tour) startTour("general"); }, 2200);
}
function addParentTourButton() {
  const box = document.getElementById("parent-dashboard-content");
  if (!box || box.querySelector(".tour-help-btn")) return;
  const b = document.createElement("button");
  b.className = "tour-help-btn"; b.innerHTML = `🎬 ${bi("كيف تعمل؟", "tourHelp")}`;
  b.onclick = () => startTour("parent");
  box.prepend(b);
}

// ============================================================
//  🌙 ÉCRAN D'ACCUEIL — choix simple, connexion en 3 étapes, profils mémorisés
// ============================================================
const WL_LANGS = ["fr", "nl", "en", "es"];
const WL = {
    hello:        ["أهلًا وسهلًا", "Bienvenue", "Welkom", "Welcome", "Bienvenido"],
    student:      ["تلميذ", "Élève", "Leerling", "Pupil", "Alumno"],
    studentSub:   ["أتعلّم الحروف", "J'apprends", "Ik leer", "I'm learning", "Aprendo"],
    parent:       ["وليّ أمر", "Parent", "Ouder", "Parent", "Padre / madre"],
    parentSub:    ["أتابع طفلي", "Je suis mon enfant", "Ik volg mijn kind", "I follow my child", "Sigo a mi hijo/a"],
    team:         ["فضاء المعلّمين والإدارة", "Espace équipe : professeurs et direction", "Teamruimte: leerkrachten en directie", "Staff area: teachers and principal", "Espacio del equipo: profesores y dirección"],
    teacher:      ["أستاذ", "Professeur", "Leerkracht", "Teacher", "Profesor"],
    director:     ["مدير", "Directeur", "Directeur", "Principal", "Director"],
    stepSchool:   ["المدرسة", "École", "School", "School", "Escuela"],
    stepClass:    ["القسم", "Classe", "Klas", "Class", "Clase"],
    stepMe:       ["أنا", "Moi", "Ik", "Me", "Yo"],
    schoolLabel:  ["رمز المدرسة", "Code de l'école", "Code van de school", "School code", "Código de la escuela"],
    schoolHint:   ["تعطيه المدرسة، مثل ECO-1234", "Donné par l'école, par exemple ECO-1234", "Gekregen van de school, bijvoorbeeld ECO-1234", "Given by the school, for example ECO-1234", "Lo da la escuela, por ejemplo ECO-1234"],
    classLabel:   ["القسم ورمزه", "La classe et son code", "De klas en haar code", "The class and its code", "La clase y su código"],
    classHint:    ["يعطي المعلّم رمز القسم، مثل CLS-AB12C", "Le professeur donne le code de classe, par exemple CLS-AB12C", "De leerkracht geeft de klascode, bijvoorbeeld CLS-AB12C", "The teacher gives the class code, for example CLS-AB12C", "El profesor da el código de clase, por ejemplo CLS-AB12C"],
    meStudent:    ["اسمك ورمزك الشخصي", "Ton prénom et ton code personnel", "Je voornaam en je persoonlijke code", "Your first name and your personal code", "Tu nombre y tu código personal"],
    meParent:     ["اسم طفلك ورمز وليّ الأمر", "Le prénom de votre enfant et le code parent", "De voornaam van uw kind en de oudercode", "Your child's first name and the parent code", "El nombre de su hijo/a y el código de padres"],
    pinHintStudent: ["رمز من 4 أرقام يعطيه لك المعلّم", "Un code de 4 chiffres donné par ton professeur", "Een code van 4 cijfers van je leerkracht", "A 4-digit code from your teacher", "Un código de 4 cifras que te da tu profesor"],
    pinHintParent:  ["رمز وليّ الأمر يختلف عن رمز التلميذ", "Le code parent est différent du code de l'élève", "De oudercode verschilt van de code van de leerling", "The parent code is different from the pupil's code", "El código de padres es distinto del código del alumno"],
    next:         ["التالي", "Continuer", "Verder", "Continue", "Continuar"],
    demo:         ["عرض تجريبي", "Voir une démo", "Een demo bekijken", "See a demo", "Ver una demo"],
    trustVoice:   ["صوت معلّمك", "La voix de ton professeur", "De stem van je leerkracht", "Your teacher's voice", "La voz de tu profesor"],
    trustParents: ["بمتابعة الوالدين", "Suivi par les parents", "Gevolgd door de ouders", "Followed by parents", "Con seguimiento de los padres"],
    trustAds:     ["بدون إعلانات", "Sans publicité", "Zonder reclame", "No ads", "Sin publicidad"],
    welcomeBack:  ["👋 مرحبًا من جديد", "Content de te revoir", "Fijn je terug te zien", "Welcome back", "Qué bien verte de nuevo"],
    tapName:      ["اضغط على اسمك", "Touche ton prénom", "Tik op je naam", "Tap your name", "Toca tu nombre"],
    someoneElse:  ["شخص آخر", "Une autre personne", "Iemand anders", "Someone else", "Otra persona"],
    remove:       ["إزالة", "Retirer", "Verwijderen", "Remove", "Quitar"],
    wrongClass:   ["رمز القسم غير صحيح", "Code de classe incorrect", "Klascode onjuist", "Wrong class code", "Código de clase incorrecto"],
    chooseClass:  ["اختر قسمك", "Choisis ta classe", "Kies je klas", "Choose your class", "Elige tu clase"],
    typeSchool:   ["اكتب رمز المدرسة", "Écris le code de l'école", "Typ de code van de school", "Type the school code", "Escribe el código de la escuela"],
};
let wlLang = "fr";
let wlRole = "student";
let wlStep = 1;
// Arabe + langue choisie (comme partout dans l'appli)
const wlT = key => { const v = WL[key]; if (!v) return ""; const i = WL_LANGS.indexOf(currentUILang || wlLang) + 1; return i > 0 ? v[i] : v[0]; };
const wlBi = key => { const v = WL[key]; if (!v) return ""; const t = wlT(key); return t && t !== v[0] ? `${v[0]} / ${t}` : v[0]; };
// Version HTML : la traduction est isolée (<bdi>) ; stack = arabe et traduction sur deux lignes
const wlHtml = (key, stack) => { const v = WL[key]; if (!v) return ""; const t = wlT(key);
    if (!t || t === v[0]) return v[0];
    return stack ? `<span class="wl-ar">${v[0]}</span><bdi class="wl-trl" dir="auto">${t}</bdi>` : `${v[0]} / <bdi>${t}</bdi>`; };
function wlStore(k, v) { try { v === undefined ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function wlLoad(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }

function wlRenderTexts() {
    const login = document.getElementById("screen-login"); if (!login) return;
    login.querySelectorAll("[data-wl]").forEach(el => {
        const k = el.dataset.wl;
        // Les portes et onglets ont déjà l'arabe écrit à côté : on n'y met que la traduction
        if (el.classList.contains("wl-door-tr") || el.closest(".wl-team-tab")) el.textContent = wlT(k);
        else el.innerHTML = wlHtml(k, el.hasAttribute("data-stack"));
    });
    const lang = currentUILang || wlLang;
    login.querySelectorAll(".wl-langs button").forEach(b => b.classList.toggle("on", b.dataset.lang === lang));
    const me = document.getElementById("wl-me-label");
    if (me) me.innerHTML = wlHtml(wlRole === "parent" ? "meParent" : "meStudent", true);
    const ph = document.getElementById("wl-pin-hint");
    if (ph) ph.innerHTML = wlHtml(wlRole === "parent" ? "pinHintParent" : "pinHintStudent", true);
    const ft = document.getElementById("wl-form-title");
    if (ft) ft.innerHTML = wlRole === "parent" ? "👪 " + wlHtml("parent") : wlRole === "student" ? "👦 " + wlHtml("student") : "👩‍🏫 " + wlHtml("team", true);
    wlRenderResume();
    document.querySelector(".wl-free-quran")?.classList.toggle("hidden", !RECITERS_ENABLED);
}
window.wlSetLang = (lang) => {
    wlLang = lang; wlStore("hourouf_lang", lang);
    applyFeatureTranslations(lang); // traduit aussi le sous-titre et « من أنت؟ »
};

// --- Portes et formulaire ---
window.wlChooseRole = (role, btn) => {
    wlRole = role;
    try { fqClose(); } catch (e) {}
    window.selectRole(role, btn);
    document.getElementById("wl-form").classList.toggle("parent", role === "parent");
    const pin = document.getElementById("student-pin"); if (pin) pin.placeholder = "🔐 • • • •";
    document.getElementById("wl-doors").classList.add("hidden");
    document.getElementById("wl-resume").classList.add("hidden");
    document.getElementById("wl-form").classList.remove("hidden");
    const team = role === "teacher" || role === "schooladmin" || role === "superadmin";
    document.getElementById("wl-team-tabs").classList.toggle("hidden", !team);
    if (!team) wlGo(document.getElementById("student-school").value ? (document.getElementById("student-name-select").style.display === "block" ? 3 : 2) : 1);
    if (!team && window._wlPendingSchool && !document.getElementById("student-school").value) {
        document.getElementById("student-school-code").value = window._wlPendingSchool;
        window._wlPendingSchool = null;
        setTimeout(() => wlNext(1), 150);
    }
    wlRenderTexts();
    setTimeout(() => document.querySelector("#wl-form .login-form-block:not(.hidden) .wl-step:not(.hidden) input, #wl-form .login-form-block:not(.hidden) input")?.focus(), 80);
};
window.wlShowTeam = () => {
    const first = document.querySelector('.wl-team-tab[data-role="teacher"]');
    wlChooseRole("teacher", first);
};
window.wlBack = () => {
    document.getElementById("wl-form").classList.add("hidden");
    document.getElementById("wl-doors").classList.remove("hidden");
    wlRenderResume();
    // la porte « élève » reste le choix par défaut
    const stu = document.querySelector('.wl-door[data-role="student"]');
    if (stu && wlRole !== "parent") { wlRole = "student"; window.selectRole("student", stu); }
};
function wlGo(n) {
    wlStep = n;
    document.querySelectorAll("#form-student .wl-step").forEach(s => s.classList.toggle("hidden", +s.dataset.step !== n));
    document.querySelectorAll("#wl-steps li").forEach(li => {
        const s = +li.dataset.s;
        li.classList.toggle("done", s < n); li.classList.toggle("now", s === n);
    });
}
window.wlGoBack = (n) => { if (n < wlStep) wlGo(n); };
window.wlNext = async (n) => {
    if (n === 1) {
        if (!document.getElementById("student-school-code").value.trim()) { showError(wlBi("typeSchool")); return; }
        await window.resolveSchoolCode();
        if (document.getElementById("student-school").value) { wlGo(2); setTimeout(() => document.getElementById("student-class").focus(), 1900); }
    } else if (n === 2) {
        if (!document.getElementById("student-class").value) { showError(wlBi("chooseClass")); return; }
        await window.loadStudentNames();
        const sel = document.getElementById("student-name-select"), msg = document.getElementById("student-list-msg");
        if (sel.style.display === "block") { wlGo(3); sel.focus(); }
        else if (msg.style.display === "none") showError(wlBi("wrongClass"));
    }
};

// --- Profils mémorisés sur cet appareil (sans le code personnel) ---
function wlRememberProfile(role, name) {
    const p = {
        role, name,
        schoolCode: document.getElementById("student-school-code")?.value.trim().toUpperCase(),
        classId: document.getElementById("student-class")?.value,
        classCode: document.getElementById("student-code")?.value.trim().toUpperCase(),
        logo: document.querySelector("#login-logo-main img")?.getAttribute("src") || "",
    };
    if (!p.schoolCode || !p.classId || !p.classCode) return;
    if (p.logo && p.logo.length > 200000) p.logo = ""; // pas d'image trop lourde dans la mémoire du navigateur
    const list = wlLoad("hourouf_profiles", []).filter(x => !(x.role === role && x.name === name && x.classId === p.classId));
    list.unshift(p);
    wlStore("hourouf_profiles", list.slice(0, 4));
}
function wlRenderResume() {
    const box = document.getElementById("wl-resume"); if (!box) return;
    const list = wlLoad("hourouf_profiles", []);
    const formOpen = !document.getElementById("wl-form")?.classList.contains("hidden");
    if (!list.length || formOpen) { box.classList.add("hidden"); box.innerHTML = ""; return; }
    const colors = ["#FF6B6B", "#2EA89A", "#764ba2", "#f5a623"];
    box.classList.remove("hidden");
    box.innerHTML = `<p class="wl-resume-title">${wlHtml("welcomeBack")}</p>
        <p class="wl-resume-sub">${wlHtml("tapName")}</p>
        <div class="wl-profiles">${list.map((p, i) => `
            <div class="wl-profile">
                <button class="wl-profile-btn" onclick="wlResume(${i})">
                    <span class="wl-avatar" style="background:${colors[i % colors.length]}">${p.logo ? `<img src="${p.logo}" alt="">` : ""}<b>${(p.name || "?").trim().charAt(0)}</b></span>
                    <span class="wl-profile-name">${p.name}</span>
                    <span class="wl-profile-role">${p.role === "parent" ? "👪" : "👦"}</span>
                </button>
                <button class="wl-profile-x" onclick="wlForget(${i})" title="${wlBi("remove")}" aria-label="${wlBi("remove")}">✕</button>
            </div>`).join("")}</div>`;
}
window.wlForget = (i) => { const l = wlLoad("hourouf_profiles", []); l.splice(i, 1); wlStore("hourouf_profiles", l); wlRenderResume(); };
window.wlResume = async (i) => {
    const p = wlLoad("hourouf_profiles", [])[i]; if (!p) return;
    const door = document.querySelector(`.wl-door[data-role="${p.role}"]`);
    wlChooseRole(p.role, door);
    document.getElementById("student-school-code").value = p.schoolCode;
    await window.resolveSchoolCode();
    if (!document.getElementById("student-school").value) { wlGo(1); return; }
    document.getElementById("student-class").value = p.classId;
    document.getElementById("student-code").value = p.classCode;
    await window.loadStudentNames();
    const sel = document.getElementById("student-name-select");
    if (sel.style.display !== "block") { wlGo(2); return; }
    sel.value = p.name;
    wlGo(3);
    setTimeout(() => document.getElementById("student-pin")?.focus(), 1900); // après l'apparition du logo
};

// --- Démarrage et retour après déconnexion ---
function wlInit() {
    const saved = wlLoad("hourouf_lang", null);
    const nav = (navigator.language || "fr").slice(0, 2);
    wlLang = saved || (WL_LANGS.includes(nav) ? nav : "fr");
    wlRole = "student";
    document.getElementById("wl-form")?.classList.add("hidden");
    document.getElementById("wl-doors")?.classList.remove("hidden");
    wlGo(1);
    applyFeatureTranslations(wlLang);
    document.getElementById("screen-login")?.classList.remove("wl-played");
    void document.getElementById("screen-login")?.offsetWidth;
    document.getElementById("screen-login")?.classList.add("wl-played");
}

// ============================================================
//  🧭 ASSISTANT — aide permanente, adaptée à chaque utilisateur et toujours à jour
//  Bouton ❓ sur tous les écrans → « Ta prochaine étape » (calculée sur les vraies données),
//  « L'essentiel » (la routine de base), « Ici » (l'écran ouvert), visites 🎬, « Un souci ? »,
//  « Nouveautés » (une pastille signale chaque mise à jour de l'appli).
//  👉 À chaque nouvelle fonction : ajouter une ligne en haut de HELP_NEWS.
// ============================================================
// [icône, arabe, fr, nl, en, es]
const HL = (icon, ar, fr, nl, en, es) => ({ icon, ar, tr: { fr, nl, en, es } });
const helpLang = () => currentUILang || (currentRole ? "" : wlLang);
const helpStaff = () => ["teacher", "schooladmin", "superadmin"].includes(currentRole);
// Élève, parent, accueil : arabe + langue · Équipe : la langue seule (base française, comme le reste de l'espace équipe)
function hTx(x, stack) {
    const l = helpLang(), t = x.tr[l];
    if (helpStaff() && !l && x.ar) return x.ar; // équipe d'une école en arabe seul : l'aide en arabe
    if (helpStaff() || !x.ar) return `<bdi dir="auto">${t || x.tr.fr}</bdi>`;
    if (!t) return x.ar;
    return stack ? `<span class="h-ar">${x.ar}</span><bdi class="h-tr" dir="auto">${t}</bdi>` : `${x.ar} / <bdi>${t}</bdi>`;
}

const HELP_NEWS = [
    { date: "2026-10-11", items: [
        HL("🏫", "جولة مصوّرة للمدير", "Une présentation guidée pour la direction (bouton 🎬 dans la démo et dans l'aide ❓)", "Een begeleide voorstelling voor de directie", "A guided presentation for the principal", "Una presentación guiada para la dirección"),
        HL("📖", "أسماء السور المحفوظة", "Les noms des sourates mémorisées (élève, parent, professeur, directeur)", "De namen van de gememoriseerde soera's", "The names of memorised surahs", "Los nombres de las suras memorizadas"),
        HL("📱", "رمز QR للمدرسة يفتح التطبيق مع رمزها", "Un QR code par école : il ouvre l'appli avec le code de l'école déjà rempli", "Een QR-code per school: opent de app met de schoolcode al ingevuld", "A QR code per school: opens the app with the school code filled in", "Un código QR por escuela: abre la app con el código ya rellenado"),
        HL("🔗", "رابط للاستماع إلى قرّاء آخرين", "Un lien pour écouter d'autres récitateurs sur Quran.com", "Een link om naar andere reciteurs te luisteren op Quran.com", "A link to hear other reciters on Quran.com", "Un enlace para escuchar a otros recitadores en Quran.com") ] },
    { date: "2026-10-10", items: [
        HL("👓", "كتابة أكبر وأوضح في المساعد", "Des textes plus grands et plus lisibles dans l'assistant", "Grotere en beter leesbare tekst in de assistent", "Larger, more readable text in the assistant", "Textos más grandes y legibles en el asistente") ] },
    { date: "2026-10-09", items: [
        HL("🧭", "مساعد دائم في كلّ الشاشات", "Un assistant permanent sur tous les écrans (bouton ❓)", "Een vaste assistent op elk scherm (knop ❓)", "A permanent assistant on every screen (❓ button)", "Un asistente permanente en todas las pantallas (botón ❓)"),
        HL("🌙", "شاشة ترحيب جديدة وتسجيل دخول في 3 خطوات", "Nouvel écran d'accueil, connexion en 3 étapes et profils mémorisés", "Nieuw onthaalscherm, aanmelden in 3 stappen en onthouden profielen", "New welcome screen, 3-step sign-in and remembered profiles", "Nueva pantalla de inicio, acceso en 3 pasos y perfiles recordados") ] },
    { date: "2026-10-07", items: [
        HL("🎬", "جولات متحرّكة تشرح التطبيق", "Visites animées qui expliquent l'appli", "Geanimeerde rondleidingen door de app", "Animated tours of the app", "Visitas animadas de la app"),
        HL("📖", "ترجمة القرآن بالإنجليزية والإسبانية", "Traductions anglaise et espagnole du Coran", "Engelse en Spaanse vertaling van de Koran", "English and Spanish Quran translations", "Traducciones inglesa y española del Corán"),
        HL("📷", "صورة الطفل في النسخة العائلية", "Photo de l'enfant (version famille)", "Foto van het kind (gezinsversie)", "Child's photo (family version)", "Foto del niño (versión familiar)") ] },
    { date: "2026-10-06", items: [
        HL("🎮", "مغامرة حروفي: نجوم وأوسمة وتحدّيات", "Hourouf Aventure : étoiles, badges et défis", "Hourouf Avontuur: sterren, badges en uitdagingen", "Hourouf Adventure: stars, badges and challenges", "Aventura Hourouf: estrellas, insignias y retos"),
        HL("👪", "التسجيلات تمرّ عبر الوالدين", "Les enregistrements passent par les parents", "Opnames gaan via de ouders", "Recordings go through the parents", "Las grabaciones pasan por los padres") ] },
    { date: "2026-10-04", items: [
        HL("🔊", "اختبار «ما هذا المقطع؟»", "Quiz « Quelle syllabe entends-tu ? »", "Quiz « Welke lettergreep hoor je? »", "« Which syllable do you hear? » quiz", "Cuestionario « ¿Qué sílaba oyes? »"),
        HL("🎤", "استمع إلى نفسك وقارن", "Écoute-toi et compare", "Luister naar jezelf en vergelijk", "Listen to yourself and compare", "Escúchate y compara") ] },
];

// Routine de base par rôle. seq:true = étapes dans l'ordre (numérotées), sinon simple liste
const HELP_ROUTINE = {
    student: { seq: true, title: HL("⏱️", "حصّتي اليومية (15 دقيقة)", "Ma séance du jour (15 min)", "Mijn sessie van vandaag (15 min)", "My daily session (15 min)", "Mi sesión del día (15 min)"), steps: [
        { k: ["letter"],    go: "learn",   ...HL("📖", "اكتشف حرفًا أو راجعه", "Découvre ou revois une lettre", "Ontdek of herhaal een letter", "Discover or review a letter", "Descubre o repasa una letra") },
        { k: ["hk"],        go: "harakat", ...HL("🔤", "أضف الحركات وردّد", "Ajoute les voyelles et répète", "Voeg de klinkers toe en zeg ze na", "Add the vowels and repeat", "Añade las vocales y repite") },
        { k: ["compare"],   go: "harakat", ...HL("🎤", "سجّل صوتك وقارن", "Enregistre-toi et compare", "Neem jezelf op en vergelijk", "Record yourself and compare", "Grábate y compara") },
        { k: ["tab:trace"], go: "trace",   ...HL("✏️", "اكتب الحرف بإصبعك", "Trace la lettre avec ton doigt", "Schrijf de letter met je vinger", "Trace the letter with your finger", "Traza la letra con el dedo") },
        { k: ["quizDone"],  go: "quiz",    ...HL("🎯", "أنجز اختبارًا", "Fais un quiz", "Maak een quiz", "Do a quiz", "Haz un cuestionario") },
        { k: ["tab:quran"], go: "quran",   ...HL("🕌", "راجع آية من القرآن", "Révise un verset du Coran", "Herhaal een vers uit de Koran", "Review a Quran verse", "Repasa un versículo del Corán") } ] },
    parent: { seq: false, title: HL("🗓️", "ما يفيد طفلك كلّ أسبوع", "Ce qui aide votre enfant chaque semaine", "Wat uw kind elke week helpt", "What helps your child each week", "Lo que ayuda a su hijo/a cada semana"), steps: [
        HL("🔥", "تأكّد أنّه يتدرّب 15 دقيقة كلّ يوم", "Vérifiez qu'il s'entraîne 15 minutes chaque jour (la flamme 🔥)", "Kijk of het elke dag 15 minuten oefent (de vlam 🔥)", "Check they practise 15 minutes a day (the flame 🔥)", "Compruebe que practica 15 minutos al día (la llama 🔥)"),
        HL("🎙️", "استمع إلى تسجيلاته وأرسل الجيّد منها إلى المعلّم", "Écoutez ses enregistrements et transmettez les meilleurs au professeur", "Beluister de opnames en stuur de beste door naar de leerkracht", "Listen to the recordings and send the best to the teacher", "Escuche las grabaciones y envíe las mejores al profesor"),
        HL("✉️", "اقرأ رسائل المدرسة وإعلاناتها", "Lisez les messages et annonces de l'école", "Lees de berichten en aankondigingen van de school", "Read the school's messages and announcements", "Lea los mensajes y anuncios de la escuela"),
        HL("💡", "ساعده على مراجعة نقطة ضعفه", "Aidez-le à réviser son point faible indiqué ici", "Help het zijn zwakke punt te herhalen", "Help them review their weak point", "Ayúdele a repasar su punto débil"),
        HL("🏅", "شجّعه على كلّ وسام جديد", "Félicitez-le pour chaque nouveau badge", "Feliciteer het bij elke nieuwe badge", "Praise them for every new badge", "Felicítele por cada nueva insignia") ] },
    teacher: { seq: false, title: HL("🗓️", "روتين المعلّم كلّ أسبوع", "Ma routine de la semaine", "Mijn weekroutine", "My weekly routine", "Mi rutina semanal"), steps: [
        HL("👥", "اطّلع على جدول «التلاميذ»: التقدّم، والحركات، ونقاط ضعف القسم", "Regardez le tableau « Élèves » : progression, harakat, points faibles de la classe", "Bekijk het overzicht « Leerlingen »: voortgang, harakat, zwakke punten", "Check the « Pupils » table: progress, harakat, class weak points", "Mire la tabla « Alumnos »: progreso, harakat, puntos débiles"),
        HL("🎙️", "استمع إلى التسجيلات التي أرسلها الأولياء وعلّمها «تمّ الاستماع»", "Écoutez les enregistrements transmis par les parents et marquez-les « écoutés »", "Beluister de opnames van de ouders en markeer ze als beluisterd", "Listen to recordings sent by parents and mark them as heard", "Escuche las grabaciones enviadas por los padres y márquelas"),
        HL("📬", "صحّح الأعمال المُسلَّمة", "Corrigez les travaux rendus", "Verbeter het ingeleverde werk", "Correct the submitted work", "Corrija los trabajos entregados"),
        HL("✏️", "انشر تمرينًا يناسب نقطة ضعف القسم", "Publiez un exercice adapté au point faible de la classe", "Publiceer een oefening voor het zwakke punt van de klas", "Publish an exercise for the class weak point", "Publique un ejercicio para el punto débil de la clase"),
        HL("📅", "سجّل الحضور في بداية الدرس", "Faites l'appel au début du cours", "Neem de aanwezigheden aan het begin van de les", "Take attendance at the start of class", "Pase lista al inicio de la clase"),
        HL("✉️", "أرسل كلمة إلى الأولياء (تهنئة، غياب…)", "Envoyez un mot aux parents (félicitation, absence…)", "Stuur een bericht naar de ouders (felicitatie, afwezigheid…)", "Send a note to parents (praise, absence…)", "Envíe un mensaje a los padres (felicitación, ausencia…)") ] },
    schooladmin: { seq: true, title: HL("🏫", "انطلاق المدرسة", "Mettre l'école en route", "De school opstarten", "Setting up the school", "Poner en marcha la escuela"), steps: [
        HL("📚", "أنشئ الأقسام، ولكلّ قسم رمز يبدأ بـ CLS", "Créez les classes (chaque classe reçoit son code CLS-…)", "Maak de klassen aan (elke klas krijgt een code CLS-…)", "Create the classes (each gets a CLS-… code)", "Cree las clases (cada una recibe un código CLS-…)"),
        HL("👩‍🏫", "أضف المعلّمين وأعطهم رمز التفعيل", "Ajoutez les professeurs et donnez-leur leur code d'activation", "Voeg de leerkrachten toe en geef hun activatiecode", "Add the teachers and give them their activation code", "Añada los profesores y deles su código de activación"),
        HL("👥", "أضف التلاميذ واحدًا واحدًا أو بملف Excel، فتُنشأ رموز التلاميذ والأولياء تلقائيًا", "Ajoutez les élèves (un par un ou par Excel) : codes élève et parent créés automatiquement", "Voeg de leerlingen toe (één voor één of via Excel): leerling- en oudercodes automatisch", "Add pupils (one by one or by Excel): pupil and parent codes are created automatically", "Añada los alumnos (uno a uno o por Excel): códigos de alumno y padres automáticos"),
        HL("📋", "اطبع «السجلّ» ووزّع الرموز على الأسر", "Imprimez le « Registre » et distribuez les codes aux familles", "Druk het « Register » af en geef de codes aan de gezinnen", "Print the « Register » and hand out the codes to families", "Imprima el « Registro » y entregue los códigos a las familias"),
        HL("⚙️", "أضف شعار المدرسة في «الإعدادات»", "Ajoutez le logo de l'école dans Paramètres", "Voeg het logo van de school toe in Instellingen", "Add the school logo in Settings", "Añada el logo de la escuela en Ajustes"),
        HL("📊", "تابع كلّ أسبوع «الإحصائيات» و«التواصل»", "Suivez chaque semaine les Statistiques et la Communication", "Volg elke week de Statistieken en de Communicatie", "Check Statistics and Communication each week", "Consulte cada semana Estadísticas y Comunicación") ] },
    superadmin: { seq: false, title: HL("👑", "إدارة المنصّة", "Gestion de la plateforme", "Beheer van het platform", "Platform management", "Gestión de la plataforma"), steps: [
        HL("🏫", "أنشئ مدرسة أو عائلة، واختر لغتها، وولّد رمزها الذي يبدأ بـ ECO", "Créez une école ou une famille, choisissez sa langue et générez son code ECO-…", "Maak een school of gezin aan, kies de taal en maak de code ECO-…", "Create a school or family, choose its language and generate its ECO-… code", "Cree una escuela o familia, elija su idioma y genere su código ECO-…"),
        HL("⚙️", "«الخصائص»: الخيارات المميّزة وتواريخ الاشتراك", "« Fonctionnalités » : options premium et dates d'abonnement", "« Functies »: premium-opties en abonnementsdata", "« Features »: premium options and subscription dates", "« Funciones »: opciones premium y fechas de suscripción"),
        HL("📊", "تابع إحصائيات جميع المدارس", "Suivez les statistiques de toutes les écoles", "Volg de statistieken van alle scholen", "Follow the statistics of all schools", "Siga las estadísticas de todas las escuelas") ] },
    login: { seq: true, title: HL("🔑", "كيف أدخل؟", "Comment se connecter ?", "Hoe meld ik me aan?", "How do I sign in?", "¿Cómo entro?"), steps: [
        HL("🏫", "رمز المدرسة (ECO-1234) تعطيه المدرسة", "Le code de l'école (ECO-…) est donné par l'école", "De schoolcode (ECO-…) krijg je van de school", "The school code (ECO-…) comes from the school", "El código de la escuela (ECO-…) lo da la escuela"),
        HL("📚", "رمز القسم (CLS-AB12C) يعطيه المعلّم", "Le code de classe (CLS-…) est donné par le professeur", "De klascode (CLS-…) krijg je van de leerkracht", "The class code (CLS-…) comes from the teacher", "El código de clase (CLS-…) lo da el profesor"),
        HL("🔐", "لكلّ تلميذ رمز شخصي، ولوليّ الأمر رمز آخر", "Chaque élève a un code personnel ; le parent a un autre code", "Elke leerling heeft een eigen code; de ouder een andere", "Each pupil has a personal code; the parent has a different one", "Cada alumno tiene su código; los padres tienen otro"),
        HL("💾", "بعد أوّل دخول، يتذكّر الجهاز اسمك", "Après la première fois, l'appareil se souvient de ton prénom", "Na de eerste keer onthoudt het toestel je naam", "After the first time, the device remembers your name", "Tras la primera vez, el dispositivo recuerda tu nombre") ] },
};

// « Ici » : ce que fait l'écran ouvert
const HELP_HERE = {
    "login":           HL("🌙", "اختر «تلميذ» أو «وليّ أمر» ثم اتبع الخطوات الثلاث", "Choisis « Élève » ou « Parent », puis suis les 3 étapes", "Kies « Leerling » of « Ouder » en volg de 3 stappen", "Choose « Pupil » or « Parent », then follow the 3 steps", "Elige « Alumno » o « Padre » y sigue los 3 pasos"),
    "learn":           HL("📖", "اضغط على حرف لتسمعه وتشاهد أشكاله، ثم اضغط «فهمت!»", "Touche une lettre pour l'écouter et voir ses formes, puis « J'ai compris ! »", "Tik op een letter om ze te horen en haar vormen te zien, daarna « Begrepen! »", "Tap a letter to hear it and see its shapes, then « Got it! »", "Toca una letra para oírla y ver sus formas, luego « ¡Entendido! »"),
    "letter":          HL("🔤", "استمع، اقلب البطاقة، ثم اضغط «فهمت!» لتربح 10 نجوم", "Écoute, retourne la carte, puis « J'ai compris ! » pour gagner 10 ⭐", "Luister, draai de kaart om en tik « Begrepen! » voor 10 ⭐", "Listen, flip the card, then « Got it! » to earn 10 ⭐", "Escucha, gira la tarjeta y pulsa « ¡Entendido! » para ganar 10 ⭐"),
    "harakat":         HL("🔤", "اختر حرفًا، المس الحركات، سجّل صوتك وكوّن كلمات", "Choisis une lettre, touche les voyelles, enregistre-toi et compose des mots", "Kies een letter, tik op de klinkers, neem jezelf op en maak woorden", "Pick a letter, tap the vowels, record yourself and build words", "Elige una letra, toca las vocales, grábate y forma palabras"),
    "quiz":            HL("🎯", "ابدأ بالمستوى ⭐ ثم ارتقِ", "Commence par le niveau ⭐, puis monte", "Begin met niveau ⭐ en ga dan hoger", "Start with level ⭐, then move up", "Empieza por el nivel ⭐ y luego sube"),
    "trace":           HL("✏️", "اختر حرفًا واتبع الخطّ بإصبعك", "Choisis une lettre et suis le trait avec ton doigt", "Kies een letter en volg de lijn met je vinger", "Pick a letter and follow the line with your finger", "Elige una letra y sigue la línea con el dedo"),
    "exercises":       HL("📋", "هنا تمارين معلّمك: أنجزها ثم أرسلها", "Ici, les exercices de ton professeur : fais-les puis envoie-les", "Hier staan de oefeningen van je leerkracht: maak ze en stuur ze op", "Here are your teacher's exercises: do them and send them", "Aquí están los ejercicios de tu profesor: hazlos y envíalos"),
    "vocab":           HL("📖", "تعلّم كلمات جديدة بالصور والصوت", "Apprends de nouveaux mots avec images et sons", "Leer nieuwe woorden met beeld en geluid", "Learn new words with pictures and sounds", "Aprende palabras nuevas con imágenes y sonidos"),
    "quran":           HL("🕌", "اختر سورة: استمع، ردّد، ثم احفظ آية بعد آية", "Choisis une sourate : écoute, répète, puis mémorise verset après verset", "Kies een soera: luister, herhaal en leer vers per vers", "Pick a surah: listen, repeat, then memorise verse by verse", "Elige una sura: escucha, repite y memoriza versículo a versículo"),
    "parent":          HL("👪", "تابع تقدّم طفلك وتسجيلاته ورسائل المدرسة", "Suivez la progression, les enregistrements et les messages de l'école", "Volg de voortgang, de opnames en de berichten van de school", "Follow progress, recordings and school messages", "Siga el progreso, las grabaciones y los mensajes de la escuela"),
    "t-students":      HL("👥", "تقدّم كلّ تلميذ؛ وتشير ⚠️ إلى نقطة ضعف", "La progression de chaque élève ; ⚠️ signale un point faible", "De voortgang van elke leerling; ⚠️ toont een zwak punt", "Each pupil's progress; ⚠️ flags a weak point", "El progreso de cada alumno; ⚠️ indica un punto débil"),
    "t-classlist":     HL("📋", "قائمة القسم، جاهزة للطباعة", "La liste de la classe, à imprimer", "De klaslijst, om af te drukken", "The class list, ready to print", "La lista de la clase, para imprimir"),
    "t-attendance":    HL("📅", "اختر التاريخ، وحدّد الحاضرين والغائبين، ثمّ احفظ", "Chargez la date, cochez présents et absents, enregistrez", "Laad de datum, vink aanwezig/afwezig aan en sla op", "Load the date, tick present/absent and save", "Cargue la fecha, marque presentes/ausentes y guarde"),
    "t-exercises":     HL("✏️", "أنشئ تمرينًا للقسم كلّه أو لتلميذ واحد: حرف، أو كلمة، أو أشكال، أو تمرين حرّ", "Créez un exercice (lettre, mot, formes, libre) pour toute la classe ou un élève", "Maak een oefening voor de hele klas of één leerling", "Create an exercise for the whole class or one pupil", "Cree un ejercicio para toda la clase o un alumno"),
    "t-submissions":   HL("📬", "الرسوم التي أرسلها التلاميذ", "Les dessins envoyés par les élèves", "De tekeningen die leerlingen opstuurden", "Drawings sent by pupils", "Los dibujos enviados por los alumnos"),
    "t-recordings":    HL("🎙️", "لا تظهر هنا إلّا التسجيلات التي أرسلها الأولياء", "Seuls les enregistrements transmis par les parents apparaissent ici", "Alleen opnames die ouders doorstuurden verschijnen hier", "Only recordings forwarded by parents appear here", "Solo aparecen las grabaciones enviadas por los padres"),
    "t-comms":         HL("📢", "تواصل مع الإدارة واقرأ الإعلانات", "Échangez avec la direction et lisez les annonces", "Wissel berichten uit met de directie en lees de aankondigingen", "Talk with the principal and read announcements", "Hable con la dirección y lea los anuncios"),
    "sa-classes":      HL("📚", "أنشئ الأقسام وأضف التلاميذ (👥)", "Créez les classes et ajoutez les élèves (👥)", "Maak klassen aan en voeg leerlingen toe (👥)", "Create classes and add pupils (👥)", "Cree clases y añada alumnos (👥)"),
    "sa-teachers":     HL("👩‍🏫", "أضف معلّمًا وأعطه رمز التفعيل", "Ajoutez un professeur et donnez-lui son code d'activation", "Voeg een leerkracht toe en geef de activatiecode", "Add a teacher and give the activation code", "Añada un profesor y dele el código de activación"),
    "sa-absences":     HL("📅", "تابع الغيابات وصدّرها إلى Excel", "Suivez les absences et exportez-les en Excel", "Volg de afwezigheden en exporteer naar Excel", "Track absences and export to Excel", "Siga las ausencias y expórtelas a Excel"),
    "sa-stats":        HL("📊", "نظرة شاملة: الحروف، والحركات، والقرآن، حسب القسم وحسب التلميذ", "Vue d'ensemble : lettres, harakat, Coran, par classe et par élève", "Overzicht: letters, harakat, Koran, per klas en per leerling", "Overview: letters, harakat, Quran, by class and pupil", "Vista general: letras, harakat, Corán, por clase y alumno"),
    "sa-settings":     HL("⚙️", "شعار المدرسة والرمز الذي يُعطى للأسر", "Logo de l'école et code à communiquer aux familles", "Logo van de school en code voor de gezinnen", "School logo and code for families", "Logo de la escuela y código para las familias"),
    "sa-comms":        HL("📢", "إعلانات للمعلّمين أو للأولياء، ورسائل مباشرة", "Annonces aux professeurs ou aux parents, et messages directs", "Aankondigingen voor leerkrachten of ouders en directe berichten", "Announcements to teachers or parents, and direct messages", "Anuncios a profesores o padres y mensajes directos"),
};

// « Un souci ? » — les problèmes les plus fréquents
const HELP_FAQ = [
    { q: HL("🔄", "لا أرى الجديد", "Je ne vois pas la nouveauté", "Ik zie de nieuwigheid niet", "I don't see the new feature", "No veo la novedad"),
      a: HL("", "على الحاسوب: Ctrl+Shift+R. على الهاتف: أغلق الصفحة وافتحها من جديد", "Ordinateur : Ctrl+Maj+R. Téléphone : fermez l'onglet puis rouvrez-le", "Computer: Ctrl+Shift+R. Telefoon: sluit het tabblad en open het opnieuw", "Computer: Ctrl+Shift+R. Phone: close the tab and open it again", "Ordenador: Ctrl+Mayús+R. Teléfono: cierre la pestaña y vuelva a abrirla") },
    { q: HL("🔇", "لا أسمع شيئًا", "Je n'entends rien", "Ik hoor niets", "I can't hear anything", "No oigo nada"),
      a: HL("", "ارفع الصوت. على iPhone أوقف الوضع الصامت (الزرّ الجانبي)", "Montez le volume. Sur iPhone, désactivez le mode silencieux (bouton sur le côté)", "Zet het volume hoger. Op iPhone: zet de stille modus uit (knop aan de zijkant)", "Turn the volume up. On iPhone, turn off silent mode (side switch)", "Suba el volumen. En iPhone, quite el modo silencio (botón lateral)") },
    { q: HL("🎤", "الميكروفون لا يعمل", "Le micro ne marche pas", "De microfoon werkt niet", "The microphone doesn't work", "El micrófono no funciona"),
      a: HL("", "اضغط على 🔒 بجانب العنوان واسمح بالميكروفون", "Touchez 🔒 à côté de l'adresse du site et autorisez le micro", "Tik op 🔒 naast het adres en sta de microfoon toe", "Tap 🔒 next to the address and allow the microphone", "Toque 🔒 junto a la dirección y permita el micrófono") },
    { q: HL("🗣️", "لا توجد قراءة طبيعية", "Pas de lecture naturelle", "Geen natuurlijk lezen", "No natural reading", "No hay lectura natural"),
      a: HL("", "افتح التطبيق في Microsoft Edge أو على الهاتف", "Ouvrez l'appli dans Microsoft Edge ou sur un téléphone / une tablette", "Open de app in Microsoft Edge of op een telefoon / tablet", "Open the app in Microsoft Edge or on a phone / tablet", "Abra la app en Microsoft Edge o en un teléfono / tableta") },
    { q: HL("🔐", "نسيت رمزي", "J'ai oublié mon code", "Ik ben mijn code vergeten", "I forgot my code", "Olvidé mi código"),
      a: HL("", "اطلبه من معلّمك أو من الإدارة", "Demandez-le au professeur ou à la direction", "Vraag hem aan de leerkracht of de directie", "Ask the teacher or the principal", "Pídalo al profesor o a la dirección") },
    { q: HL("🔎", "الكتابة صغيرة جدًّا", "Le texte est trop petit", "De tekst is te klein", "The text is too small", "El texto es demasiado pequeño"),
      a: HL("", "على الحاسوب: Ctrl و + للتكبير. على الهاتف: باعد بين إصبعين على الشاشة", "Ordinateur : Ctrl et + pour agrandir (Ctrl et 0 pour revenir). Téléphone : écartez deux doigts sur l'écran", "Computer: Ctrl en + om te vergroten (Ctrl en 0 om terug te gaan). Telefoon: spreid twee vingers op het scherm", "Computer: Ctrl and + to enlarge (Ctrl and 0 to reset). Phone: spread two fingers on the screen", "Ordenador: Ctrl y + para ampliar (Ctrl y 0 para volver). Teléfono: separe dos dedos en la pantalla") },
    { q: HL("📲", "ضع التطبيق على الشاشة الرئيسية", "Mettre l'appli sur l'écran d'accueil", "De app op het startscherm zetten", "Put the app on the home screen", "Poner la app en la pantalla de inicio"),
      a: HL("", "iPhone: زرّ المشاركة ← «إلى الشاشة الرئيسية». Android: ⋮ ← «إضافة إلى الشاشة الرئيسية»", "iPhone : bouton Partager → « Sur l'écran d'accueil ». Android : ⋮ → « Ajouter à l'écran d'accueil »", "iPhone: Deel-knop → « Zet op beginscherm ». Android: ⋮ → « Toevoegen aan startscherm »", "iPhone: Share → « Add to Home Screen ». Android: ⋮ → « Add to Home screen »", "iPhone: Compartir → « Añadir a pantalla de inicio ». Android: ⋮ → « Añadir a pantalla de inicio »") },
];

const HELP_UI = {
    title:   HL("🧭", "كيف أساعدك؟", "Comment puis-je t'aider ?", "Hoe kan ik je helpen?", "How can I help you?", "¿Cómo puedo ayudarte?"),
    titleA:  HL("🧭", "كيف أساعدك؟", "Comment puis-je vous aider ?", "Hoe kan ik u helpen?", "How can I help you?", "¿Cómo puedo ayudarle?"),
    next:    HL("🎯", "خطوتك التالية", "Ta prochaine étape", "Je volgende stap", "Your next step", "Tu siguiente paso"),
    nextA:   HL("🎯", "الخطوة التالية", "Votre prochaine étape", "Uw volgende stap", "Your next step", "Su siguiente paso"),
    here:    HL("📍", "في هذه الصفحة", "Sur cet écran", "Op dit scherm", "On this screen", "En esta pantalla"),
    tours:   HL("🎬", "شاهد كيف يعمل", "Voir comment ça marche", "Bekijk hoe het werkt", "See how it works", "Ver cómo funciona"),
    faq:     HL("🛠️", "مشكلة؟", "Un souci ?", "Een probleem?", "A problem?", "¿Algún problema?"),
    news:    HL("✨", "الجديد", "Nouveautés", "Nieuw", "What's new", "Novedades"),
    go:      HL("", "اذهب", "Y aller", "Ga", "Go", "Ir"),
    nothing: HL("✅", "لا شيء عاجل الآن، كلّ شيء على ما يرام", "Rien d'urgent pour l'instant : tout est à jour", "Niets dringends op dit moment: alles is bijgewerkt", "Nothing urgent right now: everything is up to date", "Nada urgente por ahora: todo está al día"),
    allDone: HL("🌟", "أحسنت! أنجزت حصّة اليوم", "Bravo, ta séance du jour est faite !", "Goed zo, je sessie van vandaag is klaar!", "Well done, today's session is complete!", "¡Bravo, tu sesión de hoy está hecha!"),
    fab:     HL("", "مساعدة", "Aide", "Hulp", "Help", "Ayuda"),
};

// Ce qui a déjà été fait aujourd'hui (pour cocher la routine de l'élève)
function gameMark(key) {
    const g = window._game; if (!g || window._tourRunning) return;
    const today = todayLocalIso();
    if (!g.acts || g.acts.day !== today) g.acts = { day: today, k: [] };
    if (!g.acts.k.includes(key)) { g.acts.k.push(key); gameSave(); }
}
const doneToday = key => { const a = window._game?.acts; return !!(a && a.day === todayLocalIso() && a.k.includes(key)); };

function helpContext() {
    const screen = document.querySelector(".screen.active")?.id || "";
    if (screen === "screen-login") return "login";
    if (screen === "screen-letter") return "letter";
    if (screen === "screen-menu") return (document.querySelector("#screen-menu .tab-btn.active")?.id || "tab-btn-learn").replace("tab-btn-", "");
    if (screen === "screen-parent") return "parent";
    const tab = document.querySelector(`#${screen} .admin-tab.active`)?.getAttribute("onclick") || "";
    return (tab.match(/'([a-z-]+)'/) || [])[1] || "";
}
function helpRole() { return currentRole || "login"; }

// 🎯 Suggestions calculées à partir des vraies données
async function helpSuggestions() {
    const role = helpRole(), out = [];
    try {
        if (role === "student" && currentUser) {
            const data = await getStudentData(currentUser), g = window._game;
            const nextLetter = lettres.findIndex((_, i) => !(data.learned || []).includes(i));
            const pending = +(document.getElementById("exercise-badge")?.textContent || 0);
            if (pending && !document.getElementById("exercise-badge")?.classList.contains("hidden"))
                out.push({ ...HL("📋", `لديك ${pending} تمرين`, `Tu as ${pending} exercice(s) à faire`, `Je hebt ${pending} oefening(en) te maken`, `You have ${pending} exercise(s) to do`, `Tienes ${pending} ejercicio(s) por hacer`), act: "tab:exercises" });
            if (g && g.dayXp < GAME_GOAL)
                out.push({ ...HL("🔥", `${GAME_GOAL - g.dayXp} نجمة لتحافظ على شعلتك`, `Encore ${GAME_GOAL - g.dayXp} ⭐ pour garder ta flamme`, `Nog ${GAME_GOAL - g.dayXp} ⭐ om je vlam te houden`, `${GAME_GOAL - g.dayXp} more ⭐ to keep your flame`, `${GAME_GOAL - g.dayXp} ⭐ más para mantener tu llama`), act: "tab:harakat" });
            if (nextLetter >= 0)
                out.push({ ...HL("📖", `اكتشف حرف ${lettres[nextLetter].l}`, `Découvre la lettre ${lettres[nextLetter].l}`, `Ontdek de letter ${lettres[nextLetter].l}`, `Discover the letter ${lettres[nextLetter].l}`, `Descubre la letra ${lettres[nextLetter].l}`), act: "letter:" + nextLetter });
            const weak = harakatStats(data).weak;
            if (weak) { const c = HK_CATS[weak];
                out.push({ ...HL("💡", `راجع ${c.ar}`, `Révise : ${DYNAMIC_I18N[c.i18n].fr}`, `Herhaal: ${DYNAMIC_I18N[c.i18n].nl}`, `Review: ${DYNAMIC_I18N[c.i18n].en}`, `Repasa: ${DYNAMIC_I18N[c.i18n].es}`), act: "tab:quiz" }); }
            const def = typeof gameChallengeDef === "function" ? gameChallengeDef() : null;
            if (def && g && !g.ch.done) out.push({ icon: def.emoji, ar: def.ar, tr: def.tr });
        } else if (role === "parent" && currentUser) {
            const data = await getStudentData(currentUser);
            const days = data.lastActivity ? Math.floor((Date.now() - Date.parse(data.lastActivity)) / 86400000) : null;
            let waiting = 0;
            try { const snap = await getDocs(collection(db, "eleves", currentUser, "recordings")); snap.forEach(s => { if (s.data().status === "parent") waiting++; }); } catch (e) {}
            if (waiting) out.push({ ...HL("🎙️", `${waiting} تسجيل في انتظارك`, `${waiting} enregistrement(s) attendent votre écoute`, `${waiting} opname(s) wachten op u`, `${waiting} recording(s) waiting for you`, `${waiting} grabación(es) le esperan`), act: "scroll:#parent-recordings" });
            if (days === null || days >= 3) out.push({ ...HL("🔥", days === null ? "لم يبدأ طفلك بعد" : `لم يتدرّب طفلك منذ ${days} أيام`,
                days === null ? "Votre enfant n'a pas encore commencé : 15 minutes suffisent pour démarrer" : `Votre enfant ne s'est pas entraîné depuis ${days} jours : 15 minutes par jour suffisent`,
                days === null ? "Uw kind is nog niet begonnen: 15 minuten volstaan om te starten" : `Uw kind oefende al ${days} dagen niet: 15 minuten per dag volstaan`,
                days === null ? "Your child hasn't started yet: 15 minutes is enough to begin" : `Your child hasn't practised for ${days} days: 15 minutes a day is enough`,
                days === null ? "Su hijo/a aún no ha empezado: 15 minutos bastan para empezar" : `Su hijo/a no practica desde hace ${days} días: 15 minutos al día bastan`) });
            const weak = harakatStats(data).weak;
            if (weak) { const c = HK_CATS[weak];
                out.push({ ...HL("💡", `ساعده على مراجعة ${c.ar}`, `Aidez-le à réviser : ${DYNAMIC_I18N[c.i18n].fr}`, `Help het herhalen: ${DYNAMIC_I18N[c.i18n].nl}`, `Help them review: ${DYNAMIC_I18N[c.i18n].en}`, `Ayúdele a repasar: ${DYNAMIC_I18N[c.i18n].es}`) }); }
        } else if (role === "teacher") {
            const n = id => { const b = document.getElementById(id); return b && !b.classList.contains("hidden") ? (+b.textContent || 1) : 0; };
            if (n("recordings-badge")) out.push({ ...HL("🎙️", `تسجيلات للاستماع: ${n("recordings-badge")}`, `${n("recordings-badge")} enregistrement(s) à écouter`, `${n("recordings-badge")} opname(s) te beluisteren`, `${n("recordings-badge")} recording(s) to listen to`, `${n("recordings-badge")} grabación(es) por escuchar`), act: "teacher:t-recordings" });
            if (n("submissions-badge")) out.push({ ...HL("📬", "أعمال مُسلَّمة تنتظر تصحيحك", "Des travaux rendus attendent votre correction", "Ingeleverd werk wacht op verbetering", "Submitted work is waiting for correction", "Hay trabajos entregados por corregir"), act: "teacher:t-submissions" });
            if (n("teacher-comms-badge")) out.push({ ...HL("📢", "رسالة جديدة من الإدارة", "Nouveau message de la direction", "Nieuw bericht van de directie", "New message from the principal", "Nuevo mensaje de la dirección"), act: "teacher:t-comms" });
            const weak = document.getElementById("teacher-harakat-weak")?.textContent.trim();
            if (weak) out.push({ icon: "💡", ar: "", tr: { fr: weak, nl: weak, en: weak, es: weak }, act: "teacher:t-exercises" });
        } else if (role === "schooladmin") {
            const n = id => { const b = document.getElementById(id); return b && !b.classList.contains("hidden"); };
            if (n("dir-comms-badge")) out.push({ ...HL("📢", "رسالة جديدة في «التواصل»", "Nouveau message dans Communication", "Nieuw bericht in Communicatie", "New message in Communication", "Nuevo mensaje en Comunicación"), act: "admin:sa-comms" });
        }
    } catch (e) { console.warn("help", e); }
    return out.slice(0, 4);
}
window.helpAct = (act) => {
    helpClose();
    const [kind, arg] = act.split(":");
    if (kind === "tab") { const b = document.getElementById("tab-btn-" + arg); if (document.getElementById("screen-letter")?.classList.contains("active")) window.showMenu?.(); if (b) window.switchTab(arg, b); }
    if (kind === "letter") openLetter(+arg);
    if (kind === "scroll") document.querySelector(arg)?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (kind === "teacher") { const b = document.getElementById("t-tab-btn-" + arg.replace("t-", "")); if (b) window.switchTeacherTab(arg, b); }
    if (kind === "admin") { const b = document.querySelector(`.admin-tab[onclick*="'${arg}'"]`); if (b) window.switchAdminTab(arg, b); }
};

// Le journal des nouveautés est un outil de suivi pour le Super Admin : élèves, parents, professeurs
// et directeurs ne le voient pas (ni la pastille rouge sur le bouton d'aide).
const helpShowNews = () => currentRole === "superadmin";
function helpNewsUnseen() { return helpShowNews() && wlLoad("hourouf_news_seen", "") < HELP_NEWS[0].date; }
function helpRenderFab() {
    let b = document.getElementById("help-fab");
    if (!b) {
        b = document.createElement("button");
        b.id = "help-fab"; b.className = "help-fab";
        b.onclick = () => window.openHelp();
        document.body.appendChild(b);
    }
    b.innerHTML = `<span class="help-fab-q">؟</span><span class="help-fab-l">${hTx(HELP_UI.fab)}</span>${helpNewsUnseen() ? `<span class="help-fab-dot"></span>` : ""}`;
    b.setAttribute("aria-label", "مساعدة / Aide / Hulp / Help / Ayuda");
}
function helpClose() { document.getElementById("help-sheet-bg")?.remove(); }
window.helpClose = helpClose; // appelé par la croix ✕ et les boutons de l'aide

window.openHelp = async () => {
    helpClose();
    const role = helpRole(), ctx = helpContext(), adult = role !== "student" && role !== "login";
    const routine = HELP_ROUTINE[role] || HELP_ROUTINE.login;
    const here = HELP_HERE[ctx];
    const bg = document.createElement("div");
    bg.id = "help-sheet-bg"; bg.className = "help-sheet-bg";
    bg.onclick = e => { if (e.target === bg) helpClose(); };
    const line = (x) => `<span class="help-i">${x.icon}</span><span class="help-t">${hTx(x, true)}</span>`;
    const allDone = role === "student" && routine.steps.every(s => s.k.some(doneToday));
    const tours = role === "student" ? ["general", "harakat", "quiz", "quran", "game"] : role === "parent" ? ["parent"] : role === "schooladmin" ? (currentOrgType === "family" ? ["family"] : ["director"]) : [];
    bg.innerHTML = `<div class="help-sheet" role="dialog" aria-modal="true" dir="${helpStaff() && helpLang() ? "ltr" : "rtl"}">
        <div class="help-grip"></div>
        <div class="help-head"><h2>${hTx(adult ? HELP_UI.titleA : HELP_UI.title, true)}</h2><button class="help-x" onclick="helpClose()" aria-label="✕">✕</button></div>

        ${role === "login" ? "" : `<section class="help-sec help-next"><h3>${hTx(adult ? HELP_UI.nextA : HELP_UI.next, true)}</h3><div id="help-sugg" class="help-sugg"><span class="help-wait">⏳</span></div></section>`}

        ${here ? `<section class="help-sec help-here"><h3>${hTx(HELP_UI.here, true)}</h3><p>${line(here)}</p></section>` : ""}

        <section class="help-sec"><h3>${hTx(routine.title, true)}</h3>
            ${allDone ? `<p class="help-alldone">${line(HELP_UI.allDone)}</p>` : ""}
            <${routine.seq ? "ol" : "ul"} class="help-routine ${routine.seq ? "seq" : ""}">${routine.steps.map(s => {
                const done = s.k && s.k.some(doneToday);
                return `<li class="${done ? "done" : ""}" ${s.go ? `onclick="helpAct('tab:${s.go}')"` : ""}>${line(s)}${done ? `<span class="help-check">✅</span>` : ""}</li>`; }).join("")}
            </${routine.seq ? "ol" : "ul"}>
        </section>

        ${tours.length ? `<section class="help-sec"><h3>${hTx(HELP_UI.tours, true)}</h3><div class="help-tours">${tours.map(k => {
            const d = TOURS[k], seen = (window._game?.toursSeen || []).includes(k);
            return `<button onclick="helpClose(); startTour('${k}')">${d.icon} ${gTr(d.title.ar, d.title.tr)} ${seen ? "✅" : ""}</button>`; }).join("")}</div></section>` : ""}

        <section class="help-sec"><h3>${hTx(HELP_UI.faq, true)}</h3>
            ${HELP_FAQ.map(f => `<details class="help-faq"><summary>${line(f.q)}</summary><p>${hTx(f.a)}</p></details>`).join("")}
        </section>

        ${helpShowNews() ? `<section class="help-sec help-news"><h3>${hTx(HELP_UI.news, true)} ${helpNewsUnseen() ? `<span class="help-new-tag">NEW</span>` : ""}</h3>
            ${HELP_NEWS.slice(0, 3).map(n => `<div class="help-news-day"><span class="help-news-date">${isoToFr(n.date)}</span>
                <ul>${n.items.map(i => `<li>${line(i)}</li>`).join("")}</ul></div>`).join("")}
        </section>` : ""}
    </div>`;
    document.body.appendChild(bg);
    requestAnimationFrame(() => bg.classList.add("in"));
    if (helpShowNews()) wlStore("hourouf_news_seen", HELP_NEWS[0].date);
    helpRenderFab();
    // suggestions calculées après l'ouverture (lecture des données)
    const sugg = await helpSuggestions();
    const box = document.getElementById("help-sugg");
    if (!box) return;
    box.innerHTML = sugg.length
        ? sugg.map(s => `<div class="help-card">${line(s)}${s.act ? `<button onclick="helpAct('${s.act}')">${hTx(HELP_UI.go)}</button>` : ""}</div>`).join("")
        : `<div class="help-card">${line(role === "student" ? HELP_UI.allDone : HELP_UI.nothing)}</div>`;
};
document.addEventListener("keydown", e => { if (e.key === "Escape") helpClose(); });

// Démarrage : code d'école venu d'un QR code, écran d'accueil, bouton d'aide
wlApplyUrlSchool();
wlInit();
helpRenderFab();

// ============================================================
//  📖 CORAN : noms des sourates mémorisées + récitateurs reconnus
// ============================================================
// Numéro officiel de chaque sourate (pour les récitations en ligne) et nom translittéré (anglais / espagnol)
const SURAH_INFO = {
    fatiha:[1,"Al-Fatiha"], naba:[78,"An-Naba"], naziat:[79,"An-Naziat"], abasa:[80,"Abasa"], takwir:[81,"At-Takwir"],
    infitar:[82,"Al-Infitar"], moutaffifin:[83,"Al-Mutaffifin"], inchiqaq:[84,"Al-Inshiqaq"], bourouj:[85,"Al-Buruj"],
    tariq:[86,"At-Tariq"], a3la:[87,"Al-Ala"], ghachiya:[88,"Al-Ghashiya"], fajr:[89,"Al-Fajr"], balad:[90,"Al-Balad"],
    chams:[91,"Ash-Shams"], layl:[92,"Al-Layl"], doha:[93,"Ad-Duha"], charh:[94,"Ash-Sharh"], tine:[95,"At-Tin"],
    alaq:[96,"Al-Alaq"], qadr:[97,"Al-Qadr"], bayina:[98,"Al-Bayyina"], zalzala:[99,"Az-Zalzala"], adiyat:[100,"Al-Adiyat"],
    qari3a:[101,"Al-Qaria"], takathur:[102,"At-Takathur"], asr:[103,"Al-Asr"], humaza:[104,"Al-Humaza"], fil:[105,"Al-Fil"],
    quraych:[106,"Quraysh"], maoun:[107,"Al-Maun"], kawthar:[108,"Al-Kawthar"], kafirun:[109,"Al-Kafirun"], nasr:[110,"An-Nasr"],
    masad:[111,"Al-Masad"], ikhlas:[112,"Al-Ikhlas"], falaq:[113,"Al-Falaq"], nas:[114,"An-Nas"],
};
// Nom de la sourate : arabe + nom dans la langue de l'école
function surahTr(s, lang = currentUILang) {
    return lang === "nl" ? s.name_nl : lang === "fr" ? s.name_fr : lang ? (SURAH_INFO[s.id]?.[1] || "") : "";
}
// Nom latin de la sourate (ex. « Al-Fatiha »), affiché pour tous à côté du nom arabe
function surahLatin(s) { return SURAH_INFO[s.id]?.[1] || ""; }
// Traduction du nom seulement quand elle diffère du nom latin (français, néerlandais)
function surahMeaning(s) { return (currentUILang === "fr" || currentUILang === "nl") ? surahTr(s) : ""; }
function surahLabel(s) {
    const t = surahLatin(s) || surahTr(s);
    return t ? `${s.name_ar} <bdi class="sl-tr">${t}</bdi>` : s.name_ar;
}
// « 7 آيات / 7 verzen »
function ayahsCount(n) {
    const w = DYNAMIC_I18N.ayahsWord[currentUILang];
    return `${n} آيات` + (w ? ` / <bdi>${n} ${w}</bdi>` : "");
}
// « الآية 3 / Vers 3 »
function ayahNo(n) {
    const w = DYNAMIC_I18N.verseWord[currentUILang];
    return `الآية ${n}` + (w ? ` / <bdi>${w} ${n}</bdi>` : "");
}
// Sourates terminées et en cours, dans l'ordre de la liste
function quranSurahLists(data) {
    const qm = data?.quranMemorized || {};
    const done = [], ongoing = [];
    (typeof SURAHS !== "undefined" ? SURAHS : []).forEach(s => {
        const n = qm[s.id]?.length || 0;
        if (n >= s.ayahs) done.push(s); else if (n > 0) ongoing.push({ s, n });
    });
    return { done, ongoing };
}
Object.assign(DYNAMIC_I18N, {
    qMemorized:  { fr:"Sourates mémorisées", nl:"Gememoriseerde soera's", en:"Memorised surahs", es:"Suras memorizadas" },
    qOngoing:    { fr:"En cours", nl:"Bezig", en:"In progress", es:"En curso" },
    qNone:       { fr:"Aucune sourate terminée pour l'instant", nl:"Nog geen soera afgerond", en:"No surah completed yet", es:"Ninguna sura terminada por ahora" },
    qExtLink:    { fr:"Écouter d'autres récitateurs sur Quran.com", nl:"Luister naar andere reciteurs op Quran.com", en:"Listen to other reciters on Quran.com", es:"Escuchar a otros recitadores en Quran.com" },
    qExtNote:    { fr:"S'ouvre dans un nouvel onglet", nl:"Opent in een nieuw tabblad", en:"Opens in a new tab", es:"Se abre en una nueva pestaña" },
    qReciter:    { fr:"Voix", nl:"Stem", en:"Voice", es:"Voz" },
    qMyTeacher:  { fr:"Mon professeur", nl:"Mijn leerkracht", en:"My teacher", es:"Mi profesor" },
    qRecitation: { fr:"Récitation", nl:"Recitatie", en:"Recitation", es:"Recitación" },
    qOffline:    { fr:"Récitation indisponible (connexion ?) : voix du professeur utilisée", nl:"Recitatie niet beschikbaar (verbinding?): stem van de leerkracht gebruikt", en:"Recitation unavailable (connection?): teacher's voice used", es:"Recitación no disponible (¿conexión?): se usa la voz del profesor" },
});
// Bloc « Sourates mémorisées » (parent, élève, fenêtre prof/directeur)
function quranNamesHtml(data, compact) {
    const { done, ongoing } = quranSurahLists(data);
    return `<div class="qn ${compact ? "qn-compact" : ""}">
        <div class="qn-title">📖 ${bi("السور المحفوظة", "qMemorized")} <b>${done.length}</b></div>
        ${done.length ? `<div class="qn-chips">${done.map(s => `<span class="qn-chip done">✅ ${surahLabel(s)}</span>`).join("")}</div>`
                      : `<p class="qn-none">${bi("لم تكتمل أي سورة بعد", "qNone")}</p>`}
        ${ongoing.length ? `<div class="qn-sub">⏳ ${bi("قيد الحفظ", "qOngoing")}</div>
            <div class="qn-chips">${ongoing.map(({ s, n }) => `<span class="qn-chip"><span>${surahLabel(s)}</span><i style="--p:${Math.round(n / s.ayahs * 100)}%"></i><small>${n}/${s.ayahs}</small></span>`).join("")}</div>` : ""}
    </div>`;
}
// Fenêtre ouverte depuis les tableaux du professeur / du directeur
window.showQuranNames = async (studentId, name) => {
    const demo = isDemoMode && (window._demoData?.students || []).find(([id]) => id === studentId);
    const data = demo ? demo[1] : await getStudentData(studentId);
    gameOpenSheet(`<h2>👤 ${name}</h2>${quranNamesHtml(data)}`);
};

// ---------- Récitateurs (récitations murattal publiées gratuitement par alquran.cloud / everyayah) ----------
// ⏸️ REPORTÉ : mettre à true quand l'autorisation écrite des ayants droit sera obtenue.
// Désactivé : seule la voix du professeur est utilisée, et l'écoute libre de l'accueil est masquée.
const RECITERS_ENABLED = false;
const QURAN_RECITERS = [
    { id: "teacher",               ar: "صوت معلّمي",            name: null },
    { id: "ar.husary",             ar: "محمود خليل الحصري",     name: "Mahmoud Khalil Al-Husary" },
    { id: "ar.minshawi",           ar: "محمد صدّيق المنشاوي",   name: "Mohamed Siddiq Al-Minshawi" },
    { id: "ar.alafasy",            ar: "مشاري راشد العفاسي",    name: "Mishary Rashid Alafasy" },
    { id: "ar.abdulbasitmurattal", ar: "عبد الباسط عبد الصمد",  name: "Abdul Basit Abdus-Samad" },
];
const quranReciter = () => { if (!RECITERS_ENABLED) return "teacher"; const r = wlLoad("hourouf_reciter", "teacher"); return QURAN_RECITERS.some(x => x.id === r) ? r : "teacher"; };
const reciterCache = {};
async function reciterUrls(surahId, edition) {
    const key = surahId + "|" + edition;
    if (reciterCache[key]) return reciterCache[key];
    const num = SURAH_INFO[surahId]?.[0]; if (!num) return null;
    const res = await fetch(`https://api.alquran.cloud/v1/surah/${num}/${edition}`);
    const j = await res.json();
    const map = {}; j.data.ayahs.forEach(a => map[a.numberInSurah] = a.audio);
    return (reciterCache[key] = map);
}
// Lecture d'un fichier en ligne (balise audio : fonctionne sans autorisation spéciale du serveur)
function playUrlAudio(url) {
    return new Promise(resolve => {
        stopCurrentQuranAudio();
        const a = new Audio(url);
        window._reciterAudio = a; window._reciterResolve = resolve;
        const end = ok => { if (window._reciterAudio === a) { window._reciterAudio = null; window._reciterResolve = null; } resolve(ok); };
        a.onended = () => end(true); a.onerror = () => end(false);
        a.play().catch(() => end(false));
    });
}
// Joue un verset avec la voix choisie ; repli sur la voix du professeur si le récitateur est injoignable
async function playQuranAyah(ayahNumber) {
    const rec = quranReciter();
    if (rec !== "teacher") {
        try {
            const urls = await reciterUrls(currentSurah.id, rec);
            if (urls?.[ayahNumber] && await playUrlAudio(urls[ayahNumber])) return true;
        } catch (e) {}
        const note = document.getElementById("quran-reciter-note");
        if (note) note.textContent = "⚠️ " + bi("التلاوة غير متوفرة", "qOffline");
    }
    return window.playNormalizedAudio(`quran/audio/${currentSurah.id}_${ayahNumber}.mp3`);
}
function renderReciterPicker() {
    const box = document.getElementById("quran-reciter"); if (!box) return;
    if (!RECITERS_ENABLED) {
        // 🔗 En attendant l'autorisation : un simple lien vers la sourate sur Quran.com (site gratuit qui gère lui-même les droits).
        // L'appli ne diffuse rien : la page s'ouvre dans un nouvel onglet, chez eux.
        const num = SURAH_INFO[currentSurah?.id]?.[0];
        box.classList.toggle("hidden", !num);
        box.innerHTML = num ? `<a class="quran-ext-link" href="https://quran.com/${num}" target="_blank" rel="noopener noreferrer">
            <span class="qel-icon">🔗</span>
            <span class="qel-text"><b>${bi("استمع إلى قرّاء آخرين على Quran.com", "qExtLink")}</b><small>${bi("يُفتح في نافذة جديدة", "qExtNote")}</small></span>
        </a>` : "";
        return;
    }
    const cur = quranReciter(), r = QURAN_RECITERS.find(x => x.id === cur);
    box.innerHTML = `<label for="quran-reciter-select">🎙️ ${bi("الصوت", "qReciter")}</label>
        <select id="quran-reciter-select" onchange="setQuranReciter(this.value)">
            ${QURAN_RECITERS.map(x => `<option value="${x.id}" ${x.id === cur ? "selected" : ""}>${x.id === "teacher" ? bi(x.ar, "qMyTeacher") : `${x.ar}${currentUILang ? " — " + x.name : ""}`}</option>`).join("")}
        </select>
        <div id="quran-reciter-note" class="quran-reciter-note">${r?.name ? `${bi("التلاوة", "qRecitation")} : ${r.name} · alquran.cloud` : ""}</div>`;
}
window.setQuranReciter = (id) => {
    wlStore("hourouf_reciter", id);
    stopCurrentQuranAudio();
    renderReciterPicker();
    if (currentQuranMode === "listen") window.speakAyah?.();
};

// ============================================================
//  🎧 ÉCOUTE LIBRE DU CORAN — sur l'écran d'accueil, sans connexion ni abonnement
//  Les récitations des grands récitateurs restent ainsi accessibles gratuitement à tous,
//  comme le demande la source qui les diffuse (alquran.cloud).
// ============================================================
Object.assign(WL, {
    freeQuran:    ["استمع إلى القرآن مجّانًا", "Écouter le Coran, gratuit et sans compte", "Luister naar de Koran, gratis en zonder account", "Listen to the Quran, free, no account", "Escuchar el Corán, gratis y sin cuenta"],
    freeQuranSub: ["تلاوات كبار القرّاء", "Récitations de grands récitateurs", "Recitaties van grote reciteurs", "Recitations by great reciters", "Recitaciones de grandes recitadores"],
    reciter:      ["القارئ", "Récitateur", "Reciteur", "Reciter", "Recitador"],
    ayah:         ["الآية", "Verset", "Vers", "Verse", "Versículo"],
    stop:         ["إيقاف", "Arrêter", "Stoppen", "Stop", "Detener"],
    offline:      ["التلاوة غير متوفرة الآن، تحقّق من الاتصال", "Récitation indisponible, vérifiez la connexion", "Recitatie niet beschikbaar, controleer de verbinding", "Recitation unavailable, check the connection", "Recitación no disponible, compruebe la conexión"],
});
let fqPlay = { token: 0, surah: null };
function fqReciter() { const r = wlLoad("hourouf_reciter_free", "ar.husary"); return QURAN_RECITERS.some(x => x.id === r && x.id !== "teacher") ? r : "ar.husary"; }
window.openFreeQuran = () => {
    if (!RECITERS_ENABLED) return;
    helpClose?.();
    const m = document.createElement("div");
    m.className = "help-sheet-bg"; m.id = "fq-bg";
    m.onclick = e => { if (e.target === m) fqClose(); };
    const cur = fqReciter(), rec = QURAN_RECITERS.find(x => x.id === cur);
    m.innerHTML = `<div class="help-sheet fq-sheet" role="dialog" aria-modal="true">
        <div class="help-grip"></div>
        <div class="help-head"><h2>🎧 ${wlHtml("freeQuran", true)}</h2><button class="help-x" onclick="fqClose()" aria-label="✕">✕</button></div>
        <div class="fq-reciter">
            <label for="fq-reciter">🎙️ ${wlHtml("reciter")}</label>
            <select id="fq-reciter" onchange="fqSetReciter(this.value)">${QURAN_RECITERS.filter(x => x.id !== "teacher").map(x =>
                `<option value="${x.id}" ${x.id === cur ? "selected" : ""}>${x.ar} — ${x.name}</option>`).join("")}</select>
        </div>
        <div id="fq-now" class="fq-now hidden"></div>
        <div class="fq-list">${SURAHS.map(s => `<button class="fq-surah" id="fq-${s.id}" onclick="fqPlaySurah('${s.id}')">
            <span class="fq-num">${SURAH_INFO[s.id][0]}</span>
            <span class="fq-name"><b>${s.name_ar}</b><small>${(currentUILang || wlLang) === "nl" ? s.name_nl : (currentUILang || wlLang) === "fr" ? s.name_fr : SURAH_INFO[s.id][1]}</small></span>
            <span class="fq-play">▶️</span></button>`).join("")}</div>
        <p class="fq-credit">${rec.ar} · ${rec.name} — alquran.cloud</p>
    </div>`;
    document.body.appendChild(m);
    requestAnimationFrame(() => m.classList.add("in"));
};
window.fqClose = () => { fqStop(); document.getElementById("fq-bg")?.remove(); };
window.fqSetReciter = (id) => { wlStore("hourouf_reciter_free", id); const s = fqPlay.surah; fqStop(); const b = document.getElementById("fq-bg"); if (b) { b.remove(); openFreeQuran(); if (s) fqPlaySurah(s); } };
function fqStop() {
    fqPlay.token++; fqPlay.surah = null;
    stopCurrentQuranAudio();
    document.querySelectorAll(".fq-surah.on").forEach(b => { b.classList.remove("on"); b.querySelector(".fq-play").textContent = "▶️"; });
    document.getElementById("fq-now")?.classList.add("hidden");
}
window.fqStopBtn = fqStop;
window.fqPlaySurah = async (surahId) => {
    if (fqPlay.surah === surahId) { fqStop(); return; } // 2e appui = arrêt
    fqStop();
    const token = fqPlay.token, s = SURAHS.find(x => x.id === surahId), rec = fqReciter();
    fqPlay.surah = surahId;
    const btn = document.getElementById("fq-" + surahId);
    btn?.classList.add("on"); if (btn) btn.querySelector(".fq-play").textContent = "⏹️";
    const now = document.getElementById("fq-now");
    const show = (html) => { if (now && token === fqPlay.token) { now.innerHTML = html; now.classList.remove("hidden"); } };
    show(`⏳ ${s.name_ar}`);
    let urls;
    try { urls = await reciterUrls(surahId, rec); } catch (e) { urls = null; }
    if (token !== fqPlay.token) return;
    if (!urls) { show(`⚠️ ${wlHtml("offline")}`); fqPlay.surah = null; btn?.classList.remove("on"); if (btn) btn.querySelector(".fq-play").textContent = "▶️"; return; }
    if (surahId !== "fatiha") { show(`🎧 ${s.name_ar} — بسم الله`); await playUrlAudio(`https://cdn.islamic.network/quran/audio/128/${rec}/1.mp3`); }
    for (let n = 1; n <= s.ayahs; n++) {
        if (token !== fqPlay.token) return;
        show(`🎧 <b>${s.name_ar}</b> — ${wlHtml("ayah")} ${n} / ${s.ayahs} <button class="fq-stop" onclick="fqStopBtn()">⏹️ ${wlHtml("stop")}</button>
              <span class="fq-bar"><i style="width:${Math.round(n / s.ayahs * 100)}%"></i></span>`);
        const ok = await playUrlAudio(urls[n]);
        if (!ok && token === fqPlay.token) { show(`⚠️ ${wlHtml("offline")}`); fqPlay.surah = null; btn?.classList.remove("on"); if (btn) btn.querySelector(".fq-play").textContent = "▶️"; return; }
    }
    if (token === fqPlay.token) fqStop();
};

// ============================================================
//  📱 QR CODE DE L'ÉCOLE — ouvre l'appli avec le code de l'école déjà rempli
//  Adresse : <site>?ecole=ECO-1234  (le code est lu à l'ouverture, puis retiré de l'adresse)
// ============================================================
const APP_URL = "https://seddikyakoubi-png.github.io/houroufapp/";
function schoolQrUrl(code) { return code && code !== "—" ? `${APP_URL}?ecole=${encodeURIComponent(code)}` : APP_URL; }
function renderSchoolQr(code) {
    const box = document.getElementById("sa-qr-box"); if (!box) return;
    box.innerHTML = "";
    if (typeof QRCode === "undefined") { box.textContent = schoolQrUrl(code); return; }
    new QRCode(box, { text: schoolQrUrl(code), width: 180, height: 180, colorDark: "#2B2560", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.M });
}
window.printSchoolQr = () => {
    const code = document.getElementById("sa-school-code-display")?.textContent.trim();
    const img = document.querySelector("#sa-qr-box canvas, #sa-qr-box img");
    const src = img ? (img.tagName === "CANVAS" ? img.toDataURL() : img.src) : "";
    const name = (document.getElementById("schooladmin-title")?.textContent || "").replace(/^[^\p{L}]+/u, "");
    const w = window.open("", "_blank");
    if (!w) { alert("Autorisez les fenêtres pop-up pour imprimer l'affiche."); return; }
    w.document.write(`<!doctype html><html lang="fr" dir="ltr"><head><meta charset="utf-8"><title>حروفي — ${name}</title>
        <style>body{font-family:Arial,sans-serif;text-align:center;color:#2B2560;padding:40px}h1{font-size:64px;margin:0}h2{margin:6px 0 24px}
        img{width:320px;height:320px}.code{font-size:30px;font-weight:900;letter-spacing:3px;margin:18px 0}p{font-size:18px;color:#333}</style></head>
        <body><h1>حروفي</h1><h2>${name}</h2><img src="${src}" alt="QR"><div class="code">${code}</div>
        <p>امسح الرمز بكاميرا الهاتف لفتح التطبيق<br>Scannez avec l'appareil photo du téléphone pour ouvrir l'appli</p>
        <p style="font-size:14px;color:#777">${schoolQrUrl(code)}</p>
        <script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`);
    w.document.close();
};
// À l'ouverture : si l'adresse contient ?ecole=…, on prépare la connexion élève / parent
function wlApplyUrlSchool() {
    let code = "";
    try { code = (new URLSearchParams(location.search).get("ecole") || "").trim().toUpperCase(); } catch (e) {}
    if (!code) return;
    window._wlPendingSchool = code;
    try { history.replaceState(null, "", location.pathname); } catch (e) {} // le code ne reste pas dans l'adresse
}

// ============================================================
//  🎤 ÉCOUTE-TOI ET COMPARE — enregistrement 100 % LOCAL
//  La voix de l'élève reste en mémoire sur l'appareil (jamais envoyée,
//  jamais stockée) et s'efface dès qu'on change de syllabe ou d'onglet.
// ============================================================
const HK_MIC_MAX_MS = 4000; // durée maximale d'un enregistrement
const hkMic = { rec: null, stream: null, url: null, audio: null, recording: false, forKey: "", timer: null, error: "" };
const hkMicSupported = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

function hkMicReset() {
    clearTimeout(hkMic.timer);
    if (hkMic.rec && hkMic.rec.state !== "inactive") { hkMic.rec.onstop = null; try { hkMic.rec.stop(); } catch (e) {} }
    if (hkMic.stream) hkMic.stream.getTracks().forEach(t => t.stop()); // on libère le micro
    if (hkMic.audio) { hkMic.audio.pause(); hkMic.audio = null; }
    if (hkMic.url) URL.revokeObjectURL(hkMic.url);                     // on efface l'enregistrement
    Object.assign(hkMic, { rec: null, stream: null, url: null, recording: false, forKey: "", error: "" });
}

function hkMicModelItem() {
    const item = lettres[harakatLetterIdx], base = harakatBase(item);
    const h = HARAKAT_LIST.find(x => x.key === harakatKey);
    return { spoken: harakatSpoken(base, h),
             path: `sons/harakat/${(item.son || "").split("/").pop().replace(/\.mp3$/i, "")}_${harakatKey}.mp3` };
}
async function hkMicPlayModel() {
    const it = hkMicModelItem();
    const loaded = await loadNormalizedBuffer(it.path);
    if (loaded) await hkPlayTrimmed(loaded); else await hkSpeakAndWait(it.spoken);
}
function hkMicPlayMine() {
    return new Promise(resolve => {
        if (!hkMic.url) return resolve();
        if (hkMic.audio) hkMic.audio.pause();
        const a = new Audio(hkMic.url);
        hkMic.audio = a;
        a.onended = resolve; a.onerror = resolve; a.onpause = resolve;
        a.play().catch(resolve);
    });
}

window.hkMicRecord = async () => {
    if (hkMic.recording) { hkMicStop(); return; }
    hkSeriesStop(); stopCurrentQuranAudio();
    hkMicReset();
    hkMic.forKey = `${harakatLetterIdx}|${harakatKey}`;
    try {
        hkMic.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
        hkMic.error = "denied"; renderHarakatMic(); return;
    }
    const chunks = [];
    const rec = new MediaRecorder(hkMic.stream);
    hkMic.rec = rec;
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
        hkMic.stream?.getTracks().forEach(t => t.stop()); hkMic.stream = null;
        hkMic.recording = false;
        if (chunks.length) hkMic.url = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
        renderHarakatMic();
        hkMicPlayMine(); // on se réécoute tout de suite
    };
    rec.start();
    hkMic.recording = true;
    renderHarakatMic();
    hkMic.timer = setTimeout(hkMicStop, HK_MIC_MAX_MS);
};
function hkMicStop() {
    clearTimeout(hkMic.timer);
    if (hkMic.rec && hkMic.rec.state !== "inactive") hkMic.rec.stop();
}
window.hkMicModel = () => { hkSeriesStop(); hkMicPlayModel(); };
window.hkMicMine = () => { stopCurrentQuranAudio(); hkMicPlayMine(); };
// 🔁 Comparer : d'abord le modèle (la voix de l'enseignant), puis la voix de l'élève
window.hkMicCompare = async () => {
    hkSeriesStop();
    const btn = document.getElementById("hk-mic-compare"); if (btn) btn.disabled = true;
    await hkMicPlayModel();
    await new Promise(r => setTimeout(r, 400));
    await hkMicPlayMine();
    if (btn) btn.disabled = false;
    gameEvent("compare");
};

function renderHarakatMic() {
    const box = document.getElementById("harakat-mic");
    if (!box) return;
    if (!hkMicSupported()) { box.innerHTML = `<p class="hk-s-hint" style="text-align:center">🎤 ${bi("لا يمكن التسجيل في هذا المتصفّح", "micUnsupported")}</p>`; return; }
    const has = !!hkMic.url, rec = hkMic.recording;
    box.innerHTML = `<div class="hk-mic ${rec ? "recording" : ""}">
        <div class="hk-mic-title">🎤 ${bi("استمع إلى نفسك وقارن", "micTitle")}</div>
        <div class="hk-mic-buttons">
            <button class="hk-mic-btn" onclick="hkMicModel()" ${rec ? "disabled" : ""}>🔊 ${bi("النموذج", "micModel")}</button>
            <button class="hk-mic-btn hk-mic-rec" onclick="hkMicRecord()">${rec ? `<span class="hk-mic-dot"></span> ${bi("إيقاف", "micStop")}` : `🎙️ ${bi("أسجّل صوتي", "micRecord")}`}</button>
            <button class="hk-mic-btn" onclick="hkMicMine()" ${has && !rec ? "" : "disabled"}>▶️ ${bi("صوتي", "micMine")}</button>
            <button id="hk-mic-compare" class="hk-mic-btn hk-mic-compare" onclick="hkMicCompare()" ${has && !rec ? "" : "disabled"}>🔁 ${bi("قارن", "micCompare")}</button>
        </div>
        ${hkMic.error === "denied" ? `<p class="hk-mic-error">⚠️ ${bi("الميكروفون غير مسموح به", "micDenied")}</p>` : ""}
        <p class="hk-mic-privacy">🔒 ${bi("تسجيلك يبقى في هذا الجهاز فقط ويُمحى تلقائيًا", "micPrivacy")}</p>
    </div>`;
}

// ============================================================
//  🎵 LECTURE EN SÉRIE (option premium « syllableSeries »)
//  Ex. : بَ بُ بِ ، تَ تُ تِ ، ثَ ثُ ثِ … jouées automatiquement,
//  avec choix des lettres, des voyelles, de l'ordre et de la vitesse.
// ============================================================
const HK_SERIES_KEYS = ["fatha", "damma", "kasra", "sukun", "mad_alif", "mad_waw", "mad_ya",
                        "shadda", "tanwin_fath", "tanwin_damm", "tanwin_kasr"]; // ordre traditionnel : a, u, i
const HK_SPEED_PAUSE = { veryfast: 0, fast: 150, normal: 500, slow: 1100 }; // pause (ms) après chaque syllabe
const HK_COMPOSE_MAX = 60;
let hkSeriesAllowed = null; // null = vérification en cours
const hkSeries = {
    letters: "current", custom: new Set([1, 2, 3]), keys: ["fatha", "damma", "kasra"],
    order: "letter", speed: "normal", loop: false,
    composed: [], composeLetter: 1,          // mode « composer » : syllabes choisies une à une {i, key}
    playing: false, paused: false, done: false, token: 0, idx: 0, seq: []
};

function hkSeriesBuild() {
    const s = hkSeries;
    let idxs = s.letters === "all" ? lettres.map((_, i) => i)
             : s.letters === "custom" ? [...s.custom].sort((a, b) => a - b)
             : [harakatLetterIdx];
    const keys = HK_SERIES_KEYS.filter(k => s.keys.includes(k));
    const make = (i, key) => {
        const item = lettres[i], base = harakatBase(item);
        if (base === "ا" && !["fatha", "kasra", "damma", "mad_alif", "mad_waw", "mad_ya"].includes(key)) return null;
        const h = HARAKAT_LIST.find(x => x.key === key);
        const soundBase = (item.son || "").split("/").pop().replace(/\.mp3$/i, "");
        return { text: harakatBuild(base, h, "isolated"), latin: harakatLatin(base, h),
                 spoken: harakatSpoken(base, h), path: `sons/harakat/${soundBase}_${key}.mp3` };
    };
    const seq = [];
    if (s.letters === "compose") {
        s.composed.forEach(c => {
            if (c.space) { seq.push({ space: true, text: "␣", latin: "", spoken: "", path: null }); return; }
            const it = make(c.i, c.key); if (it) seq.push(it);
        });
        s.seq = seq; return;
    }
    if (s.order === "move") keys.forEach(k => idxs.forEach(i => { const it = make(i, k); if (it) seq.push(it); }));
    else idxs.forEach(i => keys.forEach(k => { const it = make(i, k); if (it) seq.push(it); }));
    s.seq = seq;
}

// Repère où la voix commence et finit dans le fichier (pour ne pas jouer les silences)
function hkTrimBounds(audioBuffer) {
    if (audioBuffer._hkBounds) return audioBuffer._hkBounds;
    const data = audioBuffer.getChannelData(0), rate = audioBuffer.sampleRate;
    let peak = 0;
    for (let i = 0; i < data.length; i += 16) peak = Math.max(peak, Math.abs(data[i]));
    const thr = peak * 0.06;
    let a = 0, b = data.length - 1;
    while (a < b && Math.abs(data[a]) < thr) a++;
    while (b > a && Math.abs(data[b]) < thr) b--;
    const margin = Math.round(rate * 0.03); // 30 ms de marge pour ne rien couper de la voix
    const start = Math.max(0, a - margin) / rate, end = Math.min(data.length, b + margin) / rate;
    return (audioBuffer._hkBounds = (end > start + 0.05) ? { start, dur: end - start } : { start: 0, dur: audioBuffer.duration });
}
function hkPlayTrimmed(loaded) {
    return new Promise(resolve => {
        stopCurrentQuranAudio();
        const ctx = getAudioCtx(), src = ctx.createBufferSource(), gain = ctx.createGain();
        const { start, dur } = hkTrimBounds(loaded.audioBuffer);
        src.buffer = loaded.audioBuffer; gain.gain.value = loaded.gainValue;
        src.connect(gain); gain.connect(audioOut(ctx));
        src.onended = () => resolve(dur);
        src.start(0, start, dur);
        window._currentQuranSource = src;
    });
}
// Fait entendre une seule syllabe (quand on l'ajoute à sa série)
async function hkPreview(it) {
    if (!it) return;
    const loaded = await loadNormalizedBuffer(it.path);
    if (loaded) hkPlayTrimmed(loaded); else trySpeechSynthesis(it.spoken);
}

// ===== Lecture du MOT formé (mode « composer ») =====
// Texte du mot : les syllabes collées les unes aux autres → le navigateur lie les lettres tout seul
function hkWordParts() {
    const words = [[]];
    hkSeries.composed.forEach(c => {
        if (c.space) { words.push([]); return; }
        const item = lettres[c.i], base = harakatBase(item);
        const h = HARAKAT_LIST.find(x => x.key === c.key);
        const w = words[words.length - 1], mid = w.length > 0 && base !== "ا";
        // Dans un mot, le soukoun se lit sans le « a » d'appui : نَوْ = naw (et non « na-aw »)
        const latin = (mid && c.key === "sukun") ? (HARAKAT_TRANSLIT[base] ?? "") : harakatLatin(base, h);
        w.push({ c, mid, text: harakatBuild(base, h, "isolated"), latin, spoken: harakatSpoken(base, h),
            path: `sons/harakat/${(item.son || "").split("/").pop().replace(/\.mp3$/i, "")}_${c.key}.mp3` });
    });
    return words.filter(w => w.length);
}
let hkChain = { master: null, timers: [] };
function hkStopChain() {
    hkChain.timers.forEach(clearTimeout); hkChain.timers = [];
    if (hkChain.master) { try { hkChain.master.disconnect(); } catch (e) {} hkChain.master = null; }
    document.querySelectorAll(".hk-word-syl.on").forEach(el => el.classList.remove("on"));
}
// 🔗 Lecture liée : on enchaîne VOS enregistrements sans blanc, avec un léger fondu entre les syllabes
window.hkWordChain = async () => {
    hkSeriesStop(); stopCurrentQuranAudio(); hkStopChain();
    const words = hkWordParts(); if (!words.length) return;
    gameEvent("word", { text: words.map(w => w.map(p => p.text).join("")).join(" "), n: words.reduce((a, w) => a + w.length, 0) });
    const flat = words.flatMap((w, wi) => w.map((p, pi) => ({ ...p, wordEnd: pi === w.length - 1 && wi < words.length - 1 })));
    const loaded = await Promise.all(flat.map(p => loadNormalizedBuffer(p.path)));
    if (loaded.some(l => !l)) { hkWordNatural(); return; } // un enregistrement manque → voix de synthèse
    const ctx = getAudioCtx(); if (ctx.state === "suspended") await ctx.resume();
    const master = ctx.createGain(); master.connect(audioOut(ctx)); hkChain.master = master;
    const OVERLAP = 0.045, FADE = 0.02;
    let t = ctx.currentTime + 0.08;
    flat.forEach((p, k) => {
        const l = loaded[k];
        let { start, dur } = hkTrimBounds(l.audioBuffer);
        // Les enregistrements du soukoun et de la chadda commencent par un « a » d'appui (أَبْ، أَبَّ) :
        // au milieu d'un mot, on saute ce début pour coller la consonne à la syllabe précédente.
        if (p.mid && (p.c.key === "sukun" || p.c.key === "shadda")) { const skip = dur * 0.38; start += skip; dur -= skip; }
        const src = ctx.createBufferSource(), g = ctx.createGain();
        src.buffer = l.audioBuffer; src.connect(g); g.connect(master);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(l.gainValue, t + FADE);
        g.gain.setValueAtTime(l.gainValue, Math.max(t + FADE, t + dur - FADE));
        g.gain.linearRampToValueAtTime(0, t + dur);
        src.start(t, start, dur);
        // Surlignage de la syllabe pendant qu'elle se fait entendre
        const delay = (t - ctx.currentTime) * 1000;
        hkChain.timers.push(setTimeout(() => {
            document.querySelectorAll(".hk-word-syl").forEach((el, n) => el.classList.toggle("on", n === k));
        }, delay));
        t += dur - OVERLAP + (p.wordEnd ? 0.35 : 0);
    });
    hkChain.timers.push(setTimeout(() => document.querySelectorAll(".hk-word-syl.on").forEach(el => el.classList.remove("on")),
        (t - ctx.currentTime) * 1000 + 100));
};
// 🎙️ Choix de la voix : mémorisé sur l'appareil, puis on fait entendre le mot avec cette voix
window.hkSetVoice = (name) => {
    try { localStorage.setItem("hourouf_voice", name); } catch (e) {}
    hkWordNatural();
};
// 🗣️ Lecture naturelle : la voix de synthèse arabe lit le mot entier, lettres liées
// Les voix du navigateur arrivent parfois avec retard : on les attend (1,5 s maximum)
function waitForVoices() {
    return new Promise(resolve => {
        if (!window.speechSynthesis) return resolve([]);
        const v = window.speechSynthesis.getVoices();
        if (v.length) return resolve(v);
        const t = setTimeout(() => resolve(window.speechSynthesis.getVoices()), 1500);
        window.speechSynthesis.addEventListener?.("voiceschanged", () => { clearTimeout(t); resolve(window.speechSynthesis.getVoices()); }, { once: true });
    });
}
window.hkWordNatural = async () => {
    hkSeriesStop(); stopCurrentQuranAudio(); hkStopChain();
    const words = hkWordParts(); if (!words.length) return;
    const text = words.map(w => w.map(p => p.text).join("")).join(" ");
    await waitForVoices();
    const warn = document.getElementById("hk-word-warn");
    if (!bestArabicVoice()) {
        // Pas de voix arabe sur cet appareil : on prévient, et on lit quand même le mot avec les enregistrements
        if (warn) warn.classList.remove("hidden");
        window.hkWordChain();
        return;
    }
    if (warn) warn.classList.add("hidden");
    gameEvent("word", { text, n: words.reduce((a, w) => a + w.length, 0) });
    trySpeechSynthesis(text);
};

// Attente interrompue dès que la série est arrêtée (le jeton change)
function hkUntilStopped(promise, token) {
    return new Promise(resolve => {
        const timer = setInterval(() => { if (token !== hkSeries.token) { clearInterval(timer); resolve(); } }, 80);
        promise.then(() => { clearInterval(timer); resolve(); });
    });
}
function hkSleep(ms, token) { return hkUntilStopped(new Promise(r => setTimeout(r, ms)), token); }
function hkSpeakAndWait(text) {
    return new Promise(resolve => {
        try {
            window.speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(text);
            u.lang = "ar-SA"; u.rate = 0.75;
            const v = bestArabicVoice();
            if (v) { u.voice = v; u.lang = v.lang; }
            u.onend = resolve; u.onerror = resolve;
            window.speechSynthesis.speak(u);
            setTimeout(resolve, 2500); // filet de sécurité
        } catch (e) { resolve(); }
    });
}

async function hkSeriesRun(token) {
    const s = hkSeries;
    const loadItem = it => it.space ? Promise.resolve(null) : loadNormalizedBuffer(it.path);
    let next = loadItem(s.seq[s.idx]);
    while (token === s.token) {
        hkSeriesShow(s.idx);
        const loaded = await next;
        if (token !== s.token) return;
        // On prépare déjà la syllabe suivante pendant que celle-ci joue (pas de blanc entre les deux)
        const ni = s.idx + 1 < s.seq.length ? s.idx + 1 : (s.loop ? 0 : -1);
        next = ni >= 0 ? loadItem(s.seq[ni]) : null;
        let duration = 0.8;
        if (s.seq[s.idx].space) duration = 0.3; // un espace = petit silence entre deux mots
        else if (loaded) { duration = hkTrimBounds(loaded.audioBuffer).dur; await hkUntilStopped(hkPlayTrimmed(loaded), token); }
        else await hkUntilStopped(hkSpeakAndWait(s.seq[s.idx].spoken), token);
        if (token !== s.token) return;
        const pause = s.speed === "echo" ? Math.round(duration * 1000) + 1000 : HK_SPEED_PAUSE[s.speed];
        await hkSleep(pause, token);
        if (token !== s.token) return;
        if (ni < 0) { s.playing = false; s.done = true; s.idx = 0; renderHarakatSeries(); gameEvent("series"); return; }
        s.idx = ni;
    }
}

// Met à jour l'affichage pendant la lecture, sans tout redessiner
function hkSeriesShow(n) {
    const it = hkSeries.seq[n]; if (!it) return;
    const big = document.getElementById("hk-s-big"), lat = document.getElementById("hk-s-latin"),
          cnt = document.getElementById("hk-s-count");
    if (big) { big.textContent = it.text; big.classList.remove("pop"); void big.offsetWidth; big.classList.add("pop"); }
    if (lat) lat.textContent = it.latin;
    if (cnt) cnt.textContent = `${n + 1} / ${hkSeries.seq.length}`;
    document.querySelectorAll(".hk-s-item").forEach((el, k) => {
        el.classList.toggle("current", k === n);
        el.classList.toggle("past", k < n);
    });
    const cur = document.getElementById(`hk-s-it-${n}`);
    if (cur && typeof cur.scrollIntoView === "function") cur.scrollIntoView({ inline: "center", block: "nearest" });
}

function hkSeriesStop() {
    hkSeries.token++;
    hkStopChain();
    if (hkSeries.playing) stopCurrentQuranAudio();
    hkSeries.playing = false; hkSeries.paused = false; hkSeries.done = false; hkSeries.idx = 0;
}

window.hkSeriesPlay = () => {
    const s = hkSeries;
    if (!s.paused) { hkSeriesBuild(); s.idx = 0; }
    if (!s.seq.length) return;
    s.playing = true; s.paused = false; s.done = false;
    const token = ++s.token;
    stopCurrentQuranAudio();
    renderHarakatSeries();
    hkSeriesRun(token);
};
window.hkSeriesPause = () => {
    hkSeries.token++; stopCurrentQuranAudio();
    hkSeries.playing = false; hkSeries.paused = true;
    renderHarakatSeries();
};
window.hkSeriesStopBtn = () => { hkSeriesStop(); renderHarakatSeries(); };

// Changement d'un réglage : on arrête la série en cours puis on redessine
window.hkSeriesSet = (field, value) => {
    const s = hkSeries;
    hkSeriesStop();
    if (field === "space") { if (s.composed.length && !s.composed[s.composed.length - 1].space && s.composed.length < HK_COMPOSE_MAX) s.composed.push({ space: true }); }
    else if (field === "key") { s.keys = s.keys.includes(value) ? s.keys.filter(k => k !== value) : [...s.keys, value]; }
    else if (field === "letter") { s.custom.has(value) ? s.custom.delete(value) : s.custom.add(value); }
    else if (field === "loop") { s.loop = !s.loop; }
    else if (field === "composeLetter") { s.composeLetter = value; }
    else if (field === "add") {
        if (s.composed.length < HK_COMPOSE_MAX) {
            s.composed.push({ i: s.composeLetter, key: value });
            hkSeriesBuild(); hkPreview(s.seq[s.seq.length - 1]);
        }
    }
    else if (field === "remove") { s.composed.splice(value, 1); }
    else if (field === "undo") { s.composed.pop(); }
    else if (field === "clear") { s.composed = []; }
    else s[field] = value;
    renderHarakatSeries();
};

function renderHarakatSeries() {
    const box = document.getElementById("harakat-series");
    if (!box) return;
    if (hkSeriesAllowed === null) { box.innerHTML = ""; return; }
    if (!hkSeriesAllowed) {
        box.innerHTML = `<div class="hk-series hk-locked">
            <div class="hk-series-title">🎵 ${bi("سلسلة المقاطع", "seriesTitle")} <span class="hk-premium">🔒 ${bi("ميزة مميّزة", "seriesLocked")}</span></div>
            <div class="hk-locked-demo">بَ بُ بِ ‹ تَ تُ تِ ‹ ثَ ثُ ثِ …</div>
            <p class="hk-locked-text">${bi("تشغيل سلاسل المقاطع تلقائيًا بالسرعة التي تختارها", "seriesLockedHint")}</p>
        </div>`;
        return;
    }
    const s = hkSeries;
    if (!s.playing && !s.paused) hkSeriesBuild();
    const busy = s.playing || s.paused;
    const chip = (label, active, call, extra = "") =>
        `<button class="hk-chip ${active ? "active" : ""} ${extra}" onclick="${call}">${label}</button>`;
    const cur = s.seq[s.idx];

    const letterChips = s.letters === "custom"
        ? `<div class="hk-s-letters">${lettres.map((it, i) =>
            chip(harakatBase(it), s.custom.has(i), `hkSeriesSet('letter',${i})`, "hk-chip-letter")).join("")}</div>` : "";
    const moveChips = HK_SERIES_KEYS.map(k => {
        const h = HARAKAT_LIST.find(x => x.key === k);
        return chip(`<span class="hk-chip-ar">${harakatBuild("ب", h, "isolated")}</span>`, s.keys.includes(k), `hkSeriesSet('key','${k}')`, "hk-chip-move");
    }).join("");

    const compose = s.letters === "compose";
    const cBase = harakatBase(lettres[s.composeLetter]);
    const composeHtml = compose ? `
        <p class="hk-s-hint">${bi("اختر حرفًا ثمّ اضغط على حركة لإضافة المقطع", "composeHint")}</p>
        <div class="hk-s-label">${bi("1. اختر الحرف", "composeLetter")}</div>
        <div class="hk-s-letters">${lettres.map((it, i) =>
            chip(harakatBase(it), i === s.composeLetter, `hkSeriesSet('composeLetter',${i})`, "hk-chip-letter")).join("")}</div>
        <div class="hk-s-label">${bi("2. اضغط على الحركة للإضافة", "composeVowel")}</div>
        <div class="hk-s-row">${HK_SERIES_KEYS.filter(k => cBase !== "ا" || ["fatha", "kasra", "damma", "mad_alif", "mad_waw", "mad_ya"].includes(k)).map(k => {
            const h = HARAKAT_LIST.find(x => x.key === k);
            return `<button class="hk-chip hk-chip-move hk-chip-add" onclick="hkSeriesSet('add','${k}')"><span class="hk-chip-ar">${harakatBuild(cBase, h, "isolated")}</span></button>`;
        }).join("")}</div>
        <div class="hk-s-row" style="margin-top:8px">
            <button class="hk-chip" onclick="hkSeriesSet('space')" ${s.composed.length ? "" : "disabled"}>␣ ${bi("فاصل (كلمة جديدة)", "composeSpace")}</button>
            <button class="hk-chip" onclick="hkSeriesSet('undo')" ${s.composed.length ? "" : "disabled"}>↩️ ${bi("تراجع", "composeUndo")}</button>
            <button class="hk-chip" onclick="hkSeriesSet('clear')" ${s.composed.length ? "" : "disabled"}>🗑️ ${bi("مسح الكلّ", "composeClear")}</button>
            <span class="hk-s-count-inline">${s.composed.length} / ${HK_COMPOSE_MAX}</span>
        </div>` : "";
    const words = compose ? hkWordParts() : [];
    let sylIdx = 0;
    const wordHtml = words.length ? `<div class="hk-word">
        <div class="hk-word-label">🔗 ${bi("الكلمة المكوَّنة", "wordTitle")}</div>
        <div class="hk-word-text">${words.map(w => `<span class="hk-word-one">${w.map(p => `<span class="hk-word-syl" data-n="${sylIdx++}">${p.text}</span>`).join("")}</span>`).join(" ")}</div>
        <div class="hk-word-latin">${words.map(w => w.map(p => p.latin).join("")).join(" ")}</div>
        <div class="hk-s-controls">
            <button class="hk-btn hk-btn-main" onclick="hkWordChain()">🔗 ${bi("قراءة موصولة", "wordChain")}</button>
            <button class="hk-btn" onclick="hkWordNatural()">🗣️ ${bi("قراءة طبيعية", "wordNatural")}</button>
        </div>
        ${(() => {
            const voices = arabicVoices();
            if (voices.length < 2) return "";
            const current = bestArabicVoice();
            return `<div class="hk-voice-row">
                <label for="hk-voice">🎙️ ${bi("الصوت", "voiceLabel")}</label>
                <select id="hk-voice" class="hk-voice-select" onchange="hkSetVoice(this.value)">
                    ${voices.map(v => `<option value="${v.name.replace(/"/g, "&quot;")}" ${current && v.name === current.name ? "selected" : ""}>${voiceLabel(v)}</option>`).join("")}
                </select>
            </div>`;
        })()}
        <p id="hk-word-warn" class="hk-s-hint hidden">⚠️ ${bi("لا يوجد صوت عربي في هذا الجهاز", "wordNoVoice")}</p>
    </div>` : "";
    const controls = s.playing
        ? `<button class="hk-btn hk-btn-main" onclick="hkSeriesPause()">⏸️ ${bi("إيقاف مؤقّت", "seriesPause")}</button>
           <button class="hk-btn" onclick="hkSeriesStopBtn()">⏹️ ${bi("إيقاف", "seriesStop")}</button>`
        : s.paused
        ? `<button class="hk-btn hk-btn-main" onclick="hkSeriesPlay()">▶️ ${bi("متابعة", "seriesResume")}</button>
           <button class="hk-btn" onclick="hkSeriesStopBtn()">⏹️ ${bi("إيقاف", "seriesStop")}</button>`
        : `<button class="hk-btn hk-btn-main" onclick="hkSeriesPlay()" ${s.seq.length ? "" : "disabled"}>▶️ ${bi("استمع إلى السلسلة", "seriesPlay")}</button>`;

    box.innerHTML = `<div class="hk-series">
        <div class="hk-series-title">🎵 ${bi("سلسلة المقاطع", "seriesTitle")}</div>
        <div class="hk-s-display ${s.done ? "done" : ""}">
            <div id="hk-s-big" class="hk-s-big">${s.done ? "🎉" : busy && cur ? cur.text : (s.seq[0]?.text || "—")}</div>
            <div id="hk-s-latin" class="hk-s-latin">${s.done ? bi("أحسنت! انتهت السلسلة", "seriesDone") : busy && cur ? cur.latin : (s.seq[0]?.latin || "")}</div>
            <div id="hk-s-count" class="hk-s-count">${s.seq.length ? (busy ? `${s.idx + 1} / ${s.seq.length}` : `${s.seq.length} 🔊`) : ""}</div>
        </div>
        <div class="hk-s-ribbon">${s.seq.length
            ? s.seq.map((it, n) => `<span id="hk-s-it-${n}" class="hk-s-item ${busy && n === s.idx ? "current" : ""} ${busy && n < s.idx ? "past" : ""} ${compose && !busy ? "removable" : ""}" ${compose && !busy ? `onclick="hkSeriesSet('remove',${n})"` : ""}>${it.text}</span>`).join("")
            : `<span class="hk-s-empty">${bi("اختر حرفًا وحركة على الأقل", "seriesEmpty")}</span>`}</div>
        <div class="hk-s-controls">${controls}</div>
        ${wordHtml}

        <div class="hk-s-label">${bi("الحروف", "seriesLetters")}</div>
        <div class="hk-s-row">
            ${chip(bi("الحرف المختار", "seriesCurrent") + ` (${harakatBase(lettres[harakatLetterIdx])})`, s.letters === "current", "hkSeriesSet('letters','current')")}
            ${chip(bi("كلّ الحروف", "seriesAll"), s.letters === "all", "hkSeriesSet('letters','all')")}
            ${chip(bi("اختياري", "seriesCustom"), s.letters === "custom", "hkSeriesSet('letters','custom')")}
            ${chip("✏️ " + bi("أكوّن سلسلتي", "seriesCompose"), s.letters === "compose", "hkSeriesSet('letters','compose')")}
        </div>
        ${compose ? composeHtml : `${letterChips}
        <div class="hk-s-label">${bi("الحركات", "seriesMoves")}</div>
        <div class="hk-s-row">${moveChips}</div>

        <div class="hk-s-label">${bi("الترتيب", "seriesOrder")}</div>
        <div class="hk-s-row">
            ${chip(bi("حرفًا حرفًا", "seriesByLetter") + " <span class='hk-chip-ar'>(بَ بُ ‹ تَ تُ)</span>", s.order === "letter", "hkSeriesSet('order','letter')")}
            ${chip(bi("حركةً حركةً", "seriesByMove") + " <span class='hk-chip-ar'>(بَ تَ ‹ بُ تُ)</span>", s.order === "move", "hkSeriesSet('order','move')")}
        </div>`}

        <div class="hk-s-label">${bi("السرعة", "seriesSpeed")}</div>
        <div class="hk-s-row">
            ${chip("⚡ " + bi("سريع جدًّا", "speedVeryFast"), s.speed === "veryfast", "hkSeriesSet('speed','veryfast')")}
            ${chip("🐇 " + bi("سريع", "speedFast"), s.speed === "fast", "hkSeriesSet('speed','fast')")}
            ${chip("🚶 " + bi("عادي", "speedNormal"), s.speed === "normal", "hkSeriesSet('speed','normal')")}
            ${chip("🐢 " + bi("بطيء", "speedSlow"), s.speed === "slow", "hkSeriesSet('speed','slow')")}
            ${chip("🗣️ " + bi("أعد بعدي", "speedEcho"), s.speed === "echo", "hkSeriesSet('speed','echo')")}
            ${chip("🔁 " + bi("تكرار", "seriesLoop"), s.loop, "hkSeriesSet('loop')")}
        </div>
        ${s.speed === "echo" ? `<p class="hk-s-hint">${bi("بعد كلّ مقطع، انتظر وردّده بصوت عالٍ", "seriesEchoHint")}</p>` : ""}
    </div>`;
    if (busy) hkSeriesShow(s.idx);
}

// ====== CHECK EXERCISES ON LOGIN (badge) ======
async function checkExerciseBadge() {
    const exs = await getExercises();
    const subs = await getSubmissions();
    const myExercises = Object.entries(exs).filter(([, e]) =>
        e.active && e.schoolId === currentSchoolId && e.classId === currentClassId &&
        (e.target === "all" || e.target === currentUser)
    );
    const mySubmittedIds = Object.values(subs).filter(s => s.studentId === currentUser).map(s => s.exerciceId);
    const pending = myExercises.filter(([id]) => !mySubmittedIds.includes(id));
    const badge = document.getElementById("exercise-badge");
    if (badge) { badge.textContent = pending.length; badge.classList.toggle("hidden", pending.length === 0); }
}

// Check badge after menu loads
async function checkAndUpdateBadge() {
    if (currentRole === "student") await checkExerciseBadge();
}

// ============================================
//  LISTE DES ÉLÈVES PAR CLASSE
// ============================================

let currentClassForStudents = null;

window.openStuPanel = async (classId, className) => {
    currentClassForStudents = classId;
    try { window.excelFileChosen(document.getElementById("excel-import")); } catch (e) {}
    document.getElementById("sa-students-title").textContent = "👥 " + bi("التلاميذ", "pupilsTitle") + " — " + className;
    document.getElementById("sa-students-panel").classList.remove("hidden");
    await loadStudentsList(classId);
};

window.closeStuPanel = () => {
    document.getElementById("sa-students-panel").classList.add("hidden");
    currentClassForStudents = null;
};

// 🔐 Génère un code personnel à 4 chiffres pour un nouvel élève ou parent
function generateRandomPin() {
    return String(Math.floor(1000 + Math.random() * 9000));
}
// Génère deux codes DIFFÉRENTS l'un de l'autre (élève / parent), pour un suivi parental fiable
function generateDistinctPins() {
    const studentPin = generateRandomPin();
    let parentPin;
    do { parentPin = generateRandomPin(); } while (parentPin === studentPin);
    return { studentPin, parentPin };
}

async function loadStudentsList(classId) {
    const snap = await getDoc(doc(db, "ecoles", currentSchoolId));
    const school = snap.data();
    const cl = school?.classes?.[classId];
    const students = cl?.students || [];
    const el = document.getElementById("sa-students-list");
    window._famSchool = school; // pour afficher la formule famille (x / max enfants)

    if (students.length === 0) {
        el.innerHTML = `<p style="color:#777;text-align:center;padding:20px">${bi("لا يوجد تلاميذ — أضيفوهم أعلاه","noStudentsYet")}</p>`;
        return;
    }

    // 🔐 Récupérer le code personnel de chaque élève pour l'afficher directement
    const studentIds = students.map(name => `${currentSchoolId}_${classId}_${name}`);
    const pins = await Promise.all(studentIds.map(id => getStudentData(id)));

    el.innerHTML = `
        <table class="teacher-table">
            <thead><tr><th>#</th><th>👤 ${bi("الاسم واللقب", "thFullName")}</th><th>🔐 ${bi("رمز التلميذ", "thPupilCode")}</th><th>👪 ${bi("رمز الوليّ", "thParentCode")}</th><th>⚙️</th></tr></thead>
            <tbody>
                ${students.map((name, i) => `
                    <tr>
                        <td style="color:#777">${i+1}</td>
                        <td><strong>${name}</strong></td>
                        <td>${pins[i]?.pin
                            ? `<span class="code-badge">🔑 ${pins[i].pin}</span> <button class="btn-pin-student" onclick="setPinForStudent('${studentIds[i]}', '${name.replace(/'/g,"\\'")}')" title="Modifier le code élève">✏️</button>`
                            : `<button class="btn-admin-add" style="padding:4px 10px;font-size:13px" onclick="setPinForStudent('${studentIds[i]}', '${name.replace(/'/g,"\\'")}')">🔐 ${bi("إنشاء", "btnGenerate")}</button>`
                        }</td>
                        <td>${pins[i]?.parentPin
                            ? `<span class="code-badge" style="background:#f1effb;color:#5b4fc4">🔑 ${pins[i].parentPin}</span> <button class="btn-pin-student" onclick="setParentPinForStudent('${studentIds[i]}', '${name.replace(/'/g,"\\'")}')" title="Modifier le code parent">✏️</button>`
                            : `<button class="btn-admin-add" style="padding:4px 10px;font-size:13px;background:#8e54e9" onclick="setParentPinForStudent('${studentIds[i]}', '${name.replace(/'/g,"\\'")}')">👪 ${bi("إنشاء", "btnGenerate")}</button>`
                        }</td>
                        <td><button onclick="saRemoveStudent('${classId}', ${i})" class="btn-delete">🗑️</button></td>
                    </tr>
                `).join("")}
            </tbody>
        </table>
        <p style="color:#888;font-size:13px;margin-top:10px;text-align:center">${students.length} ${bi("تلميذ مسجَّل — رمز التلميذ ورمز الوليّ مختلفان، أعطِ كلّ رمز للشخص المناسب", "pupilsFooter")}</p>
        ${currentOrgType === "family" && window._famSchool ? `<p class="fam-plan">👨‍👩‍👧 ${bi("الصيغة العائلية", "famPlan")} : <b>${familyCount(window._famSchool)} / ${familyMax(window._famSchool)}</b></p>` : ""}
    `;
}

// ============================================================
//  👨‍👩‍👧 FORMULES FAMILLE : 1 à 5 enfants (au-delà : version école)
// ============================================================
const FAMILY_MAX_LIMIT = 5;          // plus de 5 enfants → version école
const FAMILY_MAX_DEFAULT = 5;        // anciennes familles créées avant les formules
function familyMax(school) {
    const n = Number(school?.maxChildren);
    return Number.isInteger(n) && n >= 1 ? Math.min(n, FAMILY_MAX_LIMIT) : FAMILY_MAX_DEFAULT;
}
function familyCount(school) {
    return Object.values(school?.classes || {}).reduce((a, c) => a + ((c && c.students) ? c.students.length : 0), 0);
}
// Combien d'enfants peut-on encore ajouter ? (Infinity pour une école)
function familyRoom(school) {
    if ((school?.orgType || "school") !== "family") return Infinity;
    return Math.max(0, familyMax(school) - familyCount(school));
}
const arKids = n => n === 1 ? "طفل واحد" : n === 2 ? "طفلين" : `${n} أطفال`;
function familyLimitMessage(school) {
    const max = familyMax(school), next = max + 1, L = currentUILang;
    const ar = max >= FAMILY_MAX_LIMIT
        ? `بلغتم الحدّ الأقصى للنسخة العائلية (${FAMILY_MAX_LIMIT} أطفال). لأكثر من ذلك، اتّصلوا بنا للانتقال إلى نسخة المدرسة`
        : `صيغتكم العائلية تسمح بـ${arKids(max)}. لإضافة طفل آخر، اتّصلوا بنا للانتقال إلى صيغة ${arKids(next)}`;
    const tr = max >= FAMILY_MAX_LIMIT ? {
        fr: `Vous avez atteint le maximum de la version famille (${FAMILY_MAX_LIMIT} enfants). Au-delà, contactez-nous pour passer à la version école.`,
        nl: `U hebt het maximum van de gezinsversie bereikt (${FAMILY_MAX_LIMIT} kinderen). Voor meer kinderen: contacteer ons voor de schoolversie.`,
        en: `You have reached the family version maximum (${FAMILY_MAX_LIMIT} children). For more, contact us to switch to the school version.`,
        es: `Ha alcanzado el máximo de la versión familiar (${FAMILY_MAX_LIMIT} niños). Para más, contáctenos para pasar a la versión escuela.`,
    } : {
        fr: `Votre formule famille permet ${max} enfant${max > 1 ? "s" : ""}. Pour ajouter un enfant, contactez-nous pour passer à la formule ${next} enfants.`,
        nl: `Uw gezinsformule laat ${max} ${max > 1 ? "kinderen" : "kind"} toe. Om een kind toe te voegen: contacteer ons voor de formule met ${next} kinderen.`,
        en: `Your family plan allows ${max} child${max > 1 ? "ren" : ""}. To add a child, contact us to upgrade to the ${next}-children plan.`,
        es: `Su fórmula familiar permite ${max} niño${max > 1 ? "s" : ""}. Para añadir uno, contáctenos para pasar a la fórmula de ${next} niños.`,
    };
    return "👨‍👩‍👧 " + ar + "\n\n" + (tr[L] || tr.fr);
}

window.saAddStudent = async () => {
    if(isDemoMode){alert("🎬 Mode démo : ajout désactivé.");return;}
    const firstname = document.getElementById("stu-firstname").value.trim();
    const lastname = document.getElementById("stu-lastname").value.trim();
    if (!firstname || !lastname) { alert("Entrez prénom et nom"); return; }
    if (!currentClassForStudents) return;

    const snap = await getDoc(doc(db, "ecoles", currentSchoolId));
    const school = snap.data();
    school.classes[currentClassForStudents].students = school.classes[currentClassForStudents].students || [];

    // 👨‍👩‍👧 Version famille : pas plus d'enfants que la formule choisie
    if (familyRoom(school) <= 0) { alert(familyLimitMessage(school)); return; }

    const fullName = firstname + " " + lastname;
    // Check duplicate
    if (school.classes[currentClassForStudents].students.find(s => s.toLowerCase() === fullName.toLowerCase())) {
        alert("Cet élève est déjà dans la liste !"); return;
    }

    school.classes[currentClassForStudents].students.push(fullName);
    await setDoc(doc(db, "ecoles", currentSchoolId), school);

    // 🔐 Génère automatiquement 2 codes DIFFÉRENTS pour ce nouvel élève (élève + parent), dès sa création
    const newStudentId = `${currentSchoolId}_${currentClassForStudents}_${fullName}`;
    const newStudentData = await getStudentData(newStudentId);
    const { studentPin, parentPin } = generateDistinctPins();
    newStudentData.pin = studentPin;
    newStudentData.parentPin = parentPin;
    newStudentData.schoolId = currentSchoolId;
    newStudentData.classId = currentClassForStudents;
    await saveStudentData(newStudentId, newStudentData);

    document.getElementById("stu-firstname").value = "";
    document.getElementById("stu-lastname").value = "";
    await loadStudentsList(currentClassForStudents);
    await saLoadClasses(school);
};

window.saRemoveStudent = async (classId, index) => {
    if (!confirm("Supprimer cet élève de la liste ?")) return;
    const snap = await getDoc(doc(db, "ecoles", currentSchoolId));
    const school = snap.data();
    school.classes[classId].students.splice(index, 1);
    await setDoc(doc(db, "ecoles", currentSchoolId), school);
    await loadStudentsList(classId);
    await saLoadClasses(school);
};

window.importExcel = async () => {
    const file = document.getElementById("excel-import").files[0];
    if (!file) { alert("Choisissez un fichier Excel ou CSV"); return; }
    if (!currentClassForStudents) { alert("Ouvrez d'abord la liste d'une classe"); return; }

    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            let students = [];

            if (file.name.endsWith(".csv")) {
                // Parse CSV
                const text = e.target.result;
                const lines = text.split("\n").filter(l => l.trim());
                lines.forEach((line, i) => {
                    if (i === 0 && (line.toLowerCase().includes("prénom") || line.toLowerCase().includes("prenom"))) return;
                    const parts = line.split(/[,;]/).map(p => p.trim().replace(/"/g, ""));
                    if (parts.length >= 2 && parts[0] && parts[1]) {
                        students.push(parts[0] + " " + parts[1]);
                    }
                });
            } else {
                // Parse Excel
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: "array" });
                const sheet = workbook.Sheets[workbook.SheetNames[0]];
                const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
                rows.forEach((row, i) => {
                    if (i === 0 && typeof row[0] === "string" && row[0].toLowerCase().includes("pr")) return;
                    if (row[0] && row[1]) students.push(String(row[0]).trim() + " " + String(row[1]).trim());
                });
            }

            if (students.length === 0) { alert("Aucun élève trouvé. Vérifiez le format du fichier."); return; }

            const snap = await getDoc(doc(db, "ecoles", currentSchoolId));
            const school = snap.data();
            const existing = school.classes[currentClassForStudents].students || [];

            // Add only new ones
            let added = 0, overLimit = 0;
            const newlyAdded = [];
            let room = familyRoom(school); // version famille : limite de la formule
            students.forEach(name => {
                if (!existing.find(e => e.toLowerCase() === name.toLowerCase())) {
                    if (room <= 0) { overLimit++; return; }
                    room--;
                    existing.push(name); added++; newlyAdded.push(name);
                }
            });
            school.classes[currentClassForStudents].students = existing;
            await setDoc(doc(db, "ecoles", currentSchoolId), school);

            // 🔐 Génère automatiquement 2 codes DIFFÉRENTS (élève + parent) pour chaque élève nouvellement importé
            for (const name of newlyAdded) {
                const studentId = `${currentSchoolId}_${currentClassForStudents}_${name}`;
                const studentData = await getStudentData(studentId);
                const { studentPin, parentPin } = generateDistinctPins();
                studentData.pin = studentPin;
                studentData.parentPin = parentPin;
                studentData.schoolId = currentSchoolId;
                studentData.classId = currentClassForStudents;
                await saveStudentData(studentId, studentData);
            }

            alert(`✅ ${added} élève(s) importé(s), chacun avec ses 2 codes (élève + parent) générés automatiquement !\n${students.length - added - overLimit} doublon(s) ignoré(s).` + (overLimit ? `\n\n⚠️ ${overLimit} non ajouté(s) :\n` + familyLimitMessage(school) : ""));
            document.getElementById("excel-import").value = ""; window.excelFileChosen(document.getElementById("excel-import"));
            await loadStudentsList(currentClassForStudents);
            await saLoadClasses(school);
        } catch (err) {
            alert("Erreur lors de l'import : " + err.message);
        }
    };

    if (file.name.endsWith(".csv")) reader.readAsText(file);
    else reader.readAsArrayBuffer(file);
};

window.resetStudentSelect = () => {
    const sel = document.getElementById("student-name-select");
    const msg = document.getElementById("student-list-msg");
    if(sel){ sel.style.display="none"; sel.innerHTML='<option value="">-- اختر اسمك --</option>'; }
    if(msg) msg.style.display="none";
    const codeInput = document.getElementById("student-code");
    if(codeInput) codeInput.value="";
};

// ============================================
//  LISTE DE CLASSE - Tableau de bord Prof
// ============================================

async function loadTeacherClassList() {
    const el = document.getElementById("teacher-classlist-content");
    if (!el) return;

    el.innerHTML = "<div style='text-align:center;padding:30px;color:#777'>⏳ Chargement...</div>";

    // Get class info from school
    const schoolSnap = await getDoc(doc(db, "ecoles", currentSchoolId));
    const school = schoolSnap.data();
    const classData = school?.classes?.[currentClassId];
    const className = classData?.name || "Ma classe";
    const registeredStudents = classData?.students || [];

    // Update title
    const title = document.getElementById("classlist-title");
    if (title) title.textContent = "📋 " + className + " — " + registeredStudents.length + " " + bi("تلميذ", "pupilsWord");

    if (registeredStudents.length === 0) {
        el.innerHTML = `
            <div style="text-align:center;padding:40px;color:#777">
                <div style="font-size:50px">📋</div>
                <p style="margin-top:15px;font-size:18px">Aucun élève inscrit dans cette classe</p>
                <p style="font-size:14px;margin-top:8px">Le directeur doit d'abord établir la liste des élèves</p>
            </div>`;
        return;
    }

    // Get connected students (those who have data in Firebase)
    const allStudents = await getAllStudents();
    const connectedIds = Object.keys(allStudents).filter(id =>
        id.startsWith(currentSchoolId + "_" + currentClassId + "_")
    );
    const connectedNames = connectedIds.map(id => extractStudentName(id, currentSchoolId, currentClassId).toLowerCase());

    // Build table
    const rows = registeredStudents.sort().map((name, i) => {
        const isConnected = connectedNames.includes(name.toLowerCase());
        const studentId = currentSchoolId + "_" + currentClassId + "_" + name;
        const studentData = allStudents[studentId];
        const progress = studentData ? Math.round(studentData.learned.length / lettres.length * 100) : 0;
        const lastActivity = studentData?.lastActivity
            ? new Date(studentData.lastActivity).toLocaleDateString("fr-FR")
            : "—";
        const quizCount = studentData?.quizScores?.length || 0;

        return `<tr>
            <td style="color:#777;font-size:13px">${i + 1}</td>
            <td><strong>${name}</strong></td>
            <td>
                <span style="background:${isConnected ? "#e8f8ec" : "#fff3e0"};color:${isConnected ? "#27ae60" : "#e67e22"};padding:4px 10px;border-radius:20px;font-size:13px;font-weight:700">
                    ${isConnected ? "✅ Connecté" : "⏳ Pas encore"}
                </span>
            </td>
            <td>
                <div class="progress-mini">
                    <div class="progress-mini-bar">
                        <div class="progress-mini-fill" style="width:${progress}%"></div>
                    </div>
                    <span>${progress}%</span>
                </div>
            </td>
            <td style="text-align:center">${quizCount} quiz</td>
            <td style="color:#888;font-size:13px">${lastActivity}</td>
        </tr>`;
    }).join("");

    const connected = connectedNames.length;
    const total = registeredStudents.length;

    el.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin-bottom:20px">
            <div class="summary-card">
                <div class="s-num">${total}</div>
                <div class="s-label">${bi("الطلاب المسجّلون","statRegistered")}</div>
            </div>
            <div class="summary-card">
                <div class="s-num" style="color:#27ae60">${connected}</div>
                <div class="s-label">${bi("سجّلوا الدخول","statConnected")}</div>
            </div>
            <div class="summary-card">
                <div class="s-num" style="color:#e67e22">${total - connected}</div>
                <div class="s-label">${bi("لم يسجّلوا الدخول بعد","statNotConnected")}</div>
            </div>
        </div>
        <div class="teacher-table-wrap">
            <table class="teacher-table" id="print-classlist">
                <thead>
                    <tr>
                        <th>#</th>
                        <th>👤 Nom complet</th>
                        <th>Statut</th>
                        <th>📊 Progression</th>
                        <th>🏆 Quiz</th>
                        <th>📅 Dernière activité</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        </div>
    `;
}

window.printClassList = () => {
    const schoolSnap_name = document.getElementById("classlist-title")?.textContent || "Liste de classe";
    const tableEl = document.getElementById("print-classlist");
    if (!tableEl) { alert("Aucune liste à imprimer"); return; }

    const printWindow = window.open("", "_blank");
    printWindow.document.write(`
        <!DOCTYPE html>
        <html dir="rtl">
        <head>
            <meta charset="UTF-8">
            <title>${schoolSnap_name}</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 20px; direction: rtl; }
                h2 { color: #c0392b; text-align: center; }
                h3 { color: #1a56a0; text-align: center; margin-bottom: 20px; }
                table { width: 100%; border-collapse: collapse; margin-top: 15px; }
                th { background: #1a56a0; color: white; padding: 10px; text-align: center; }
                td { padding: 8px 10px; border-bottom: 1px solid #eee; text-align: center; }
                tr:nth-child(even) { background: #f5f5f5; }
                .footer { text-align: center; margin-top: 20px; color: #888; font-size: 12px; }
            </style>
        </head>
        <body>
            <h2>حروفي — Application Alphabet Arabe</h2>
            <h3>${schoolSnap_name}</h3>
            ${tableEl.outerHTML}
            <div class="footer">Imprimé le ${new Date().toLocaleDateString("fr-FR")} — hourouf-app-2.netlify.app</div>
        </body>
        </html>
    `);
    printWindow.document.close();
    printWindow.print();
};

// ============================================
//  TABLEAU DE TRACÉ AMÉLIORÉ
// ============================================

let traceColor = "#FF6B6B";
let brushSize = 8;
let isEraserMode = false;

window.setTraceColor = (color) => {
    traceColor = color;
    isEraserMode = false;
    document.getElementById("eraser-btn")?.classList.remove("active-tool");
    document.getElementById("trace-color").value = color;
    // Update canvas context
    const canvas = document.getElementById("trace-canvas");
    if (canvas) {
        const ctx = canvas.getContext("2d");
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = color;
    }
};

window.setBrushSize = (size) => {
    brushSize = parseInt(size);
    document.getElementById("brush-size-label").textContent = size;
};

window.toggleEraser = () => {
    isEraserMode = !isEraserMode;
    const btn = document.getElementById("eraser-btn");
    if (isEraserMode) {
        btn?.classList.add("active-tool");
    } else {
        btn?.classList.remove("active-tool");
        window.setTraceColor(traceColor);
    }
};

// initTrace is already defined above - enhanced version patches it below

function setupEnhancedCanvas(canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) { console.warn("Canvas not found:", canvasId); return; }
    const isExCanvas = canvasId === "exercise-canvas";

    // Remove previous listeners by replacing only for trace canvas
    // For exercise canvas, just get context directly
    const ctx = canvas.getContext("2d");
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    let drawing = false, lx = 0, ly = 0;

    const getPos = e => {
        const r = canvas.getBoundingClientRect();
        return {
            x: (e.clientX - r.left) * (canvas.width / r.width),
            y: (e.clientY - r.top) * (canvas.height / r.height)
        };
    };

    const startD = e => {
        drawing = true;
        const p = getPos(e);
        lx = p.x; ly = p.y;
    };

    const draw = e => {
        if (!drawing) return;
        const p = getPos(e);
        // Always read fresh values from window for exercise canvas
        const eraserOn = isExCanvas ? (window.exEraserMode || false) : isEraserMode;
        const color    = isExCanvas ? (window.exColor || '#FF6B6B')  : traceColor;
        const size     = isExCanvas ? (window.exBrushSize || 8)      : brushSize;
        ctx.lineWidth = size;
        ctx.lineCap = "round";
        if (eraserOn) {
            ctx.globalCompositeOperation = "destination-out";
            ctx.strokeStyle = "rgba(0,0,0,1)";
        } else {
            ctx.globalCompositeOperation = "source-over";
            ctx.strokeStyle = color;
        }
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        lx = p.x; ly = p.y;
    };

    const stopD = () => drawing = false;

    canvas.addEventListener("mousedown", startD);
    canvas.addEventListener("mousemove", draw);
    canvas.addEventListener("mouseup", stopD);
    canvas.addEventListener("mouseleave", stopD);
    canvas.addEventListener("touchstart", e => { e.preventDefault(); startD(e.touches[0]); }, { passive: false });
    canvas.addEventListener("touchmove",  e => { e.preventDefault(); draw(e.touches[0]); }, { passive: false });
    canvas.addEventListener("touchend", stopD);
}

// ===== FOND LIGNÉ TYPE CAHIER D'ÉCOLE POUR LE TRACÉ =====
let traceBgMode = "plain"; // "plain" | "lines"

function drawNotebookBg() {
    const bg = document.getElementById("trace-bg-canvas");
    if (!bg) return;
    const ctx = bg.getContext("2d");
    const w = bg.width, h = bg.height;
    ctx.clearRect(0, 0, w, h);
    // Fond blanc de base
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    if (traceBgMode === "lines") {
        // Petites lignes horizontales fines sur toute la hauteur (ruling fin, façon papier réglé)
        ctx.strokeStyle = "#E3EDF9";
        ctx.lineWidth = 1;
        const fineSpacing = h / 16; // beaucoup de petites lignes rapprochées
        for (let y = fineSpacing; y < h; y += fineSpacing) {
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }

        // Lignes guides principales, plus marquées, par-dessus les petites lignes
        ctx.strokeStyle = "#BFD7F2";
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 4]);
        [0.25, 0.5].forEach(f => {
            ctx.beginPath(); ctx.moveTo(0, h * f); ctx.lineTo(w, h * f); ctx.stroke();
        });
        // Ligne de base principale (pleine, plus marquée) — comme la ligne d'écriture d'un cahier
        ctx.setLineDash([]);
        ctx.strokeStyle = "#8FB8E8";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, h * 0.75); ctx.lineTo(w, h * 0.75); ctx.stroke();
    }

    // ✏️ Lettre-guide grisée, dessinée DANS LE CANEVAS (et non plus en HTML par-dessus) :
    // avec textBaseline="alphabetic", la ligne de base du texte tombe exactement sur le y donné,
    // quelle que soit la police réellement chargée par le navigateur — contrairement à un
    // positionnement CSS (flex/align-items), qui dépend de la boîte de ligne de la police et
    // s'est révélé peu fiable (mesuré à des hauteurs différentes selon la police chargée).
    const guideLetter = lettres[traceSelectedLetter]?.l;
    if (guideLetter) {
        ctx.save();
        ctx.fillStyle = "rgba(0,0,0,0.06)";
        ctx.font = "900 " + (h * 0.55) + "px 'Noto Naskh Arabic', 'Tajawal', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.fillText(guideLetter, w / 2, h * 0.75);
        ctx.restore();
    }
}

window.toggleTraceBg = () => {
    traceBgMode = traceBgMode === "plain" ? "lines" : "plain";
    const btn = document.getElementById("trace-bg-toggle");
    if (btn) btn.textContent = traceBgMode === "lines" ? bi("⬜ خلفية بيضاء","whiteBg") : bi("📝 خطوط الكراسة","notebookLines");
    drawNotebookBg();
};

// Override clearCanvas
window.clearCanvas = () => {
    const c = document.getElementById("trace-canvas");
    if (!c) return;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, c.width, c.height);
};

// ============================================
//  EXERCICE FORMES — GLISSER-DÉPOSER
// ============================================

window.openFormeExercise = (exId, letterChar) => {
    // ✅ CORRECTION : si letterChar est un index numérique, le convertir en lettre arabe
    const numIdx = parseInt(letterChar);
    if (!isNaN(numIdx) && numIdx >= 0 && numIdx < lettres.length && /^\d+$/.test(String(letterChar).trim())) {
        letterChar = lettres[numIdx].l;
    }

    // Try exact match first
    let letter = lettres.find(l => l.l === letterChar);
    
    if (!letter) {
        // Try stripping diacritics
        const base = letterChar.replace(/[ً-ٰٟ]/g,'').trim();
        letter = lettres.find(l => l.l.replace(/[ً-ٰٟ]/g,'').trim() === base);
    }
    
    if (!letter) {
        // Try matching just first character
        const firstChar = [...letterChar][0];
        letter = lettres.find(l => [...l.l][0] === firstChar);
    }

    if (!letter) {
        alert("الحرف غير موجود: [" + letterChar + "] (length=" + letterChar.length + ")");
        return;
    }

    const existing = document.getElementById("exercise-modal");
    if (existing) existing.remove();

    const posNames = ["أول الكلمة", "وسط الكلمة", "آخر الكلمة مربوطة", "آخر الكلمة مطلقة"];

    // Chercher les données de formes
    const letterBase = letterChar.replace(/[ً-ٰٟ]/g,"").trim();
    const formesData = formesMots[letterChar] || formesMots[letterBase] || formesMots[letter.l];

    // Nombre de positions disponibles
    // Pour les lettres non-connectantes (ا د ذ ر ز و) : seulement 2 formes réelles
    // On détecte via letter.formes.length (2 = non-connectante, 3 = connectante)
    const maxPos = letter.formes.length <= 2 ? 2 : (formesData ? formesData.formes.length : letter.formes.length);
    const nbPos = Math.min(maxPos, formesData ? formesData.formes.length : letter.formes.length);
    const correctPos = Math.floor(Math.random() * nbPos);

    const wordStr = formesData ? (formesData.mots[correctPos] || letter.mot) : letter.mot;
    // Prioritize formesData (voweled, position-accurate) over generic letter.formes
    const correctFormeVowel = formesData
        ? formesData.formes[correctPos]
        : letter.formes[Math.min(correctPos, letter.formes.length - 1)];

    // Toutes les formes disponibles pour les choix
    const formesWithVowelsAll = formesData ? formesData.formes : letter.formes;

    window._selectedForme = null;
    window._correctForme = correctFormeVowel;
    window._correctFormePos = correctPos;  // pour le feedback explicatif
    window._exId = exId;

    // Use voweled formes if available
    const formesWithVowels = formesWithVowelsAll;
    // Shuffle formes
    const shuffled = [...formesWithVowels].sort(() => Math.random() - 0.5);

    const modal = document.createElement("div");
    modal.id = "exercise-modal";
    modal.className = "exercise-modal";
    modal.innerHTML = `
        <div class="exercise-modal-content" style="max-width:400px">
            <div class="exercise-modal-header">
                <h3 style="color:var(--primary)">🔀 ضع الشكل الصحيح</h3>
                <button onclick="closeExModal()" class="btn-close-modal">✕</button>
            </div>

            <p style="text-align:center;color:#888;font-size:15px;margin-bottom:10px">
                الحرف : <strong style="color:var(--primary);font-size:22px">${letterChar}</strong>
                &nbsp;|&nbsp; <strong style="
                    color:white;
                    background:${POS_COLORS[correctPos]?.border || 'var(--secondary)'};
                    padding:3px 12px;
                    border-radius:20px;
                    font-size:14px;
                    display:inline-block">
                    ${POS_COLORS[correctPos]?.emoji || ''} ${posNames[correctPos]}
                </strong>
            </p>

            <!-- WORD WITH BLANK - displayed as RTL arabic text with □ -->
            <div style="text-align:center;background:#f8f8f8;border-radius:20px;padding:20px 15px;margin:10px 0;direction:rtl">
                <div id="forme-word-display" style="font-size:44px;font-weight:900;font-family:Tajawal,Arial;color:var(--text);letter-spacing:2px;line-height:1.4">
                    ${buildWordWithBlank(wordStr, correctFormeVowel, correctPos, letterBase)}
                </div>
                <button 
                    data-word="${encodeURIComponent(wordStr)}"
                    onclick="speakArabic(decodeURIComponent(this.dataset.word))"
                    style="margin-top:10px;background:var(--primary);color:white;border:none;border-radius:50px;padding:8px 22px;font-size:18px;cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,0.15)">
                    🔊 استمع
                </button>
            </div>

            <!-- INSTRUCTION -->
            <p style="text-align:center;color:var(--text-light);font-size:14px;margin:10px 0">
                1️⃣ اختر الشكل الصحيح &nbsp; 2️⃣ اضغط على المربع
            </p>

            <!-- FORME CHOICES - Images PNG -->
            <div class="forme-choices" id="forme-choices-ex" style="display:flex;flex-wrap:wrap;justify-content:center;gap:12px">
                ${shuffled.map((f, fi) => {
                    const posIdx = formesWithVowelsAll.indexOf(f);
                    const isNonConnecting = letter.formes.length <= 2;
                    // Lettres non-connectantes : le générateur PNG n'a que 2 fichiers (debut/fin)
                    const posNames = isNonConnecting
                        ? ["debut","fin","fin","fin"]
                        : ["debut","mediane","fin_liee","fin_libre"];
                    const posName = posIdx >= 0 && posIdx < posNames.length ? posNames[posIdx] : "debut";
                    const letterNom = LETTER_NOM_MAP[letter.l] || null;
                    const imagePath = letterNom ? `images/formes/${letterNom}_${posName}.png` : null;

                    // Couleur selon la position de cette forme
                    const posColor = POS_COLORS[posIdx] || POS_COLORS[0];
                    const borderCol = posColor.border;
                    const bgCol     = posColor.bg;
                    const posLabel  = posColor.label;

                    return `
                    <div class="forme-chip forme-chip-img"
                        data-forme="${encodeURIComponent(f)}"
                        data-pos-idx="${posIdx}"
                        id="fc-${fi}"
                        onclick="selectFormeFromEl(this)"
                        style="display:flex;flex-direction:column;align-items:center;justify-content:center;
                               width:110px;height:120px;
                               border:3px solid ${borderCol};
                               border-radius:14px;
                               background:${bgCol};
                               cursor:pointer;transition:all 0.2s;overflow:hidden;flex-shrink:0;
                               box-shadow:0 2px 8px rgba(0,0,0,0.08)">
                        <div style="flex:1;display:flex;align-items:center;justify-content:center;width:100%">
                        ${imagePath
                            ? `<img src="${imagePath}" alt="forme" style="max-width:90%;max-height:80px;object-fit:contain;display:block" onerror="this.outerHTML='<span style=font-size:32px;font-family:Tajawal,Arial>${f}<\/span>'" />`
                            : `<span style="font-size:32px;font-family:Tajawal,Arial">${f}</span>`
                        }
                        </div>
                        <div style="font-size:11px;font-weight:700;color:${borderCol};
                                    padding:3px 0 5px;font-family:Tajawal,Arial;
                                    border-top:1px solid ${borderCol}33;width:100%;text-align:center">
                            ${posLabel}
                        </div>
                    </div>`;
                }).join("")}
            </div>

            <div id="forme-result" style="display:none;text-align:center;padding:15px;border-radius:15px;margin-top:10px"></div>
        </div>
    `;
    document.body.appendChild(modal);

    // Make blank slot clickable
    setTimeout(() => {
        const slot = document.getElementById("forme-slot");
        if (slot) slot.onclick = () => placeSelectedForme();
    }, 100);
};

// Regroupe chaque lettre arabe avec ses diacritiques (تشكيل) pour ne pas les compter séparément
function splitArabicClusters(word) {
    return word.match(/[^\u064B-\u065F\u0670][\u064B-\u065F\u0670]*/g) || [...word];
}
// Normalise les variantes de hamza pour la recherche (أ/إ/آ/ء → ا)
function normalizeArabicBase(ch) {
    return ch.replace(/[أإآء]/g, "ا");
}

function buildWordWithBlank(word, correctForme, correctPos, letterBase) {
    // ⚠️ On regroupe lettre+diacritique en un seul "cluster" avant de chercher,
    // sinon une voyelle (fatha, kasra...) peut être comptée comme un caractère
    // à part entière et décaler le trou sur la mauvaise lettre.
    const chars = splitArabicClusters(word);
    const len = chars.length;
    let blankIdx;

    // 1) Chercher la vraie position de la lettre demandée dans le mot
    const targetBase = letterBase ? normalizeArabicBase(letterBase) : null;
    const matches = targetBase
        ? chars.reduce((acc, c, i) => {
            const base = normalizeArabicBase(c.replace(/[\u064B-\u065F\u0670]/g, ""));
            if (base === targetBase) acc.push(i);
            return acc;
        }, [])
        : [];

    if (matches.length === 1) {
        // Une seule occurrence : aucune ambiguïté possible
        blankIdx = matches[0];
    } else if (matches.length > 1) {
        // Plusieurs occurrences : choisir celle qui correspond à la position demandée
        if (correctPos === 0) blankIdx = matches[0];
        else if (correctPos >= 2) blankIdx = matches[matches.length - 1];
        else blankIdx = matches[Math.floor(matches.length / 2)];
    } else {
        // 2) Repli : ancienne méthode par position générique (si la lettre n'a pas été retrouvée)
        if (correctPos === 0) blankIdx = 0;
        else if (correctPos === 1) blankIdx = len > 2 ? Math.floor(len / 2) : 1;
        else blankIdx = len - 1;
    }

    return chars.map((ch, i) => {
        if (i === blankIdx) {
            return `<span id="forme-slot" onclick="placeSelectedForme()" 
                style="display:inline-flex;align-items:center;justify-content:center;
                min-width:55px;height:65px;border:3px dashed var(--secondary);
                border-radius:12px;background:white;color:var(--secondary);
                font-size:44px;cursor:pointer;transition:all 0.2s;
                vertical-align:middle;margin:0 3px;padding:0 4px"
                title="اضغط هنا بعد اختيار الشكل">□</span>`;
        }
        return `<span style="vertical-align:middle;font-size:44px;font-weight:900;font-family:Tajawal,Arial">${ch}</span>`;
    }).join("");
}

// ✅ NOUVELLE FONCTION : lit la forme depuis data-attribute pour éviter les problèmes de caractères arabes
window.selectFormeFromEl = (el) => {
    const forme = decodeURIComponent(el.dataset.forme || "");
    if (!forme) return;
    window.selectForme(el, forme);
};

window.selectForme = (el, forme) => {
    // Deselect all
    document.querySelectorAll(".forme-chip").forEach(c => {
        c.style.background = "white";
        c.style.borderColor = "var(--purple)";
        c.style.transform = "scale(1)";
    });
    // Select this one
    el.style.background = "#f0eeff";
    el.style.borderColor = "var(--primary)";
    el.style.transform = "scale(1.1)";
    window._selectedForme = forme;
    // Marquer ce chip comme sélectionné (pour le feedback)
    document.querySelectorAll(".forme-chip").forEach(c => c.classList.remove("selected-chip"));
    if (el) el.classList.add("selected-chip");
    
    // Show hint
    const slot = document.getElementById("forme-slot");
    if (slot) {
        slot.style.borderColor = "var(--primary)";
        slot.style.animation = "pulse 0.5s";
    }
};

window.placeSelectedForme = async () => {
    if (!window._selectedForme) {
        const resultEl = document.getElementById("forme-result");
        resultEl.style.display = "block";
        resultEl.style.background = "#fff8e0";
        resultEl.style.color = "#e67e22";
        resultEl.innerHTML = "⚠️ اختر شكلاً أولاً ثم اضغط على المربع";
        setTimeout(() => resultEl.style.display = "none", 1500);
        return;
    }
    await checkFormeAnswerInWord(window._selectedForme, window._correctForme, window._exId, document.getElementById("forme-slot"));
    window._selectedForme = null;
};

// Drag events
window.dragForme = (event, forme) => {
    event.dataTransfer.setData("forme", forme);
};

let touchedForme = null;

window.touchStartForme = (event, el, forme) => {
    touchedForme = forme;
    el.classList.add("dragging");
};

window.touchMoveForme = (event) => {
    event.preventDefault();
};

window.touchEndForme = async (event, correctForme, exId) => {
    document.querySelectorAll(".forme-chip").forEach(c => c.classList.remove("dragging"));
    if (!touchedForme) return;
    await checkFormeAnswer(touchedForme, correctForme, exId);
    touchedForme = null;
};

window.dropForme = async (event, correctForme, exId) => {
    event.preventDefault();
    const dropped = event.dataTransfer.getData("forme");
    await checkFormeAnswer(dropped, correctForme, exId);
};

window.dropFormeInWord = async (event, correctForme, exId, slotEl) => {
    event.preventDefault();
    if (slotEl) slotEl.style.background = "";
    const dropped = event.dataTransfer.getData("forme");
    await checkFormeAnswerInWord(dropped, correctForme, exId, slotEl);
};

window.touchEndFormeInWord = async (event, correctForme, exId, slotEl) => {
    document.querySelectorAll(".forme-chip").forEach(c => c.classList.remove("dragging"));
    if (!touchedForme) return;
    await checkFormeAnswerInWord(touchedForme, correctForme, exId, slotEl);
    touchedForme = null;
};

async function checkFormeAnswerInWord(dropped, correctForme, exId, slotEl) {
    const resultEl = document.getElementById("forme-result");
    if (!resultEl) return;

    if (dropped === correctForme) {
        if (slotEl) {
            slotEl.innerHTML = dropped;
            slotEl.style.background = "#e8f8ec";
            slotEl.style.borderStyle = "solid";
            slotEl.style.borderColor = "var(--green)";
            slotEl.style.color = "var(--green)";
            slotEl.style.cursor = "default";
            slotEl.onclick = null;
        }
        // Disable chips
        document.querySelectorAll(".forme-chip").forEach(c => { c.onclick = null; c.style.opacity = "0.5"; });

        // Messages de félicitation variés
        const bravo = ["🌟 ممتاز!", "✅ أحسنت! 🎉", "🏆 رائع جداً!", "⭐ صحيح تماماً!", "👏 أحسنت!"];
        const bravoMsg = bravo[Math.floor(Math.random() * bravo.length)];

        // Trouver le nom de la position correcte
        const posIdx = window._correctFormePos ?? -1;
        const posNamesAr = ["أول الكلمة", "وسط الكلمة", "آخر الكلمة مربوط", "آخر الكلمة مطلق"];
        const posNamesFr = ["début du mot", "milieu du mot", "fin liée", "fin libre"];
        const posNamesNl = ["begin van het woord", "midden van het woord", "verbonden einde", "vrij einde"];
        const posColor   = POS_COLORS[posIdx] || { border: "var(--green)", bg: "#e8f8ec" };

        resultEl.style.display = "block";
        resultEl.style.background = "#e8f8ec";
        resultEl.style.color = "var(--green)";
        resultEl.innerHTML = `
            <div style="font-size:22px;font-weight:900;margin-bottom:6px">${bravoMsg}</div>
            ${posIdx >= 0 ? `
            <div style="font-size:14px;color:#555;font-family:Tajawal,Arial;direction:rtl;margin-top:4px">
                الحرف في <strong style="color:${posColor.border}">${posNamesAr[posIdx]}</strong>
                يأخذ الشكل
                <strong style="font-size:18px;color:${posColor.border}">${correctForme}</strong>
            </div>
            <div style="font-size:12px;color:#555;margin-top:4px;line-height:1.8">
                🇫🇷 En <strong>${posNamesFr[posIdx] || ""}</strong>, la lettre prend cette forme.<br>
                🇳🇱 In het <strong>${posNamesNl[posIdx] || ""}</strong> krijgt de letter deze vorm.
            </div>` : ""}
        `;

        const subId = "sub_" + Date.now();
        await saveSubmission(subId, {
            exerciceId: exId,
            studentId: currentUser,
            schoolId: currentSchoolId,
            classId: currentClassId,
            imageData: "forme_correct",
            selectedForme: dropped,
            correctForme: correctForme,
            correct: true,
            result: "correct",
            submittedAt: new Date().toISOString(),
            seen: false
        });

        setTimeout(async () => {
            closeExModal();
            await loadStudentExercises();
        }, 3000);

    } else {
        if (slotEl) {
            slotEl.style.background = "#fff0f0";
            slotEl.style.borderColor = "var(--primary)";
            setTimeout(() => {
                slotEl.style.background = "white";
                slotEl.style.borderColor = "var(--secondary)";
                slotEl.style.borderStyle = "dashed";
            }, 800);
        }
        // Deselect chip
        document.querySelectorAll(".forme-chip").forEach(c => {
            c.style.background = "white";
            c.style.borderColor = "var(--purple)";
            c.style.transform = "scale(1)";
        });
        window._selectedForme = null;

        // Message d'erreur explicatif selon la position correcte
        const posIdx = window._correctFormePos ?? -1;
        const posNamesAr = ["أول الكلمة", "وسط الكلمة", "آخر الكلمة مربوط", "آخر الكلمة مطلق"];
        const posNamesFr = ["début du mot", "milieu du mot", "fin liée", "fin libre"];
        const posNamesNl = ["begin van het woord", "midden van het woord", "verbonden einde", "vrij einde"];
        const posColor   = POS_COLORS[posIdx] || { border: "#e74c3c", bg: "#fff0f0" };

        // Trouver quelle position l'élève a choisie
        const selectedChip = document.querySelector(".forme-chip.selected-chip");
        const selectedPosIdx = selectedChip ? parseInt(selectedChip.dataset.posIdx ?? "-1") : -1;
        const selectedPosAr  = posNamesAr[selectedPosIdx] ?? "غير معروف";
        const selectedPosFr  = posNamesFr[selectedPosIdx] ?? "";
        const selectedPosNl  = posNamesNl[selectedPosIdx] ?? "";

        resultEl.style.display = "block";
        resultEl.style.background = "#fff0f0";
        resultEl.style.color = "#c0392b";
        resultEl.innerHTML = `
            <div style="font-size:20px;font-weight:900;margin-bottom:6px">❌ خطأ! حاول مرة أخرى</div>
            ${posIdx >= 0 ? `
            <div style="font-size:14px;font-family:Tajawal,Arial;direction:rtl;color:#555;margin-top:4px;line-height:1.6">
                الحرف في
                <strong style="color:${posColor.border}">${posNamesAr[posIdx]}</strong>
                — يجب اختيار الشكل المناسب لهذه الموضع
                ${selectedPosIdx >= 0 && selectedPosIdx !== posIdx ? `
                <br><span style="font-size:12px;color:#888">
                    اخترت شكل "${selectedPosAr}" ولكن الصحيح هو شكل "${posNamesAr[posIdx]}"
                </span>` : ""}
            </div>
            <div style="font-size:12px;color:#555;margin-top:6px;line-height:1.8">
                🇫🇷 La lettre est en <strong>${posNamesFr[posIdx] || ""}</strong>
                ${selectedPosIdx >= 0 && selectedPosIdx !== posIdx ? `— pas en <em>${selectedPosFr}</em>` : ""} !<br>
                🇳🇱 De letter staat aan het <strong>${posNamesNl[posIdx] || ""}</strong>
                ${selectedPosIdx >= 0 && selectedPosIdx !== posIdx ? `— niet het <em>${selectedPosNl}</em>` : ""} !
            </div>` : ""}
        `;

        // Masquer après 3 secondes (plus long pour lire l'explication)
        setTimeout(() => { resultEl.style.display = "none"; }, 3500);
    }
}

async function checkFormeAnswer(dropped, correctForme, exId) {
    const resultEl = document.getElementById("forme-result");
    const dropZone = document.getElementById("drop-zone");

    if (dropped === correctForme) {
        dropZone.innerHTML = `<span style="font-size:36px;color:var(--green)">${dropped}</span>`;
        dropZone.style.borderColor = "var(--green)";
        dropZone.style.background = "#e8f8ec";
        resultEl.style.display = "block";
        resultEl.style.background = "#e8f8ec";
        resultEl.style.color = "var(--green)";
        resultEl.innerHTML = "✅ أحسنت! الجواب صحيح!";

        // Save submission
        const subId = "sub_" + Date.now();
        await saveSubmission(subId, {
            exerciceId: exId,
            studentId: currentUser,
            schoolId: currentSchoolId,
            classId: currentClassId,
            imageData: "forme_correct",
            result: "correct",
            submittedAt: new Date().toISOString(),
            seen: false
        });

        setTimeout(async () => {
            closeExModal();
            await loadStudentExercises();
        }, 1500);
    } else {
        dropZone.style.borderColor = "var(--primary)";
        dropZone.style.background = "#fff0f0";
        resultEl.style.display = "block";
        resultEl.style.background = "#fff0f0";
        resultEl.style.color = "var(--primary)";
        resultEl.innerHTML = "❌ حاول مرة أخرى!";
        setTimeout(() => {
            dropZone.innerHTML = '<span class="drop-placeholder">?</span>';
            dropZone.style.borderColor = "";
            dropZone.style.background = "";
            resultEl.style.display = "none";
        }, 1000);
    }
}

// forme type handled inside openExerciseCanvas

// ============================================
//  GESTION DES ABSENCES
// ============================================

// Firebase helpers for absences
const saveAbsence   = async (id, data) => setDoc(doc(db, "absences", id), data);
const getAbsences   = async () => { const s = await getDocs(collection(db, "absences")); const r = {}; s.forEach(d => r[d.id] = d.data()); return r; };
const deleteAbsence = async (id) => deleteDoc(doc(db, "absences", id));

// ====== PROF - INIT ATTENDANCE TAB ======
function initAttendanceTab() {
    // Set today's date by default
    const dateInput = document.getElementById("attendance-date");
    if (dateInput && !dateInput.value) {
        dateInput.value = new Date().toISOString().split("T")[0];
    }
    loadAttendance();
    loadAttendanceHistory();
}

// ====== PROF - LOAD ATTENDANCE FORM ======
window.loadAttendance = async () => {
    const dateInput = document.getElementById("attendance-date");
    const date = dateInput?.value;
    if (!date) { alert("Choisissez une date"); return; }

    const el = document.getElementById("attendance-form");
    el.innerHTML = "<div style='text-align:center;padding:20px;color:#777'>⏳ Chargement...</div>";

    // Get class students
    const schoolSnap = await getDoc(doc(db, "ecoles", currentSchoolId));
    const school = schoolSnap.data();
    const classData = school?.classes?.[currentClassId];
    const students = classData?.students || [];

    if (students.length === 0) {
        el.innerHTML = `<div style="text-align:center;padding:30px;color:#777">
            <p>${bi("لا يوجد تلاميذ في هذا الفصل","noStudentInClass")}</p>
            <p style="font-size:13px">Le directeur doit d'abord ajouter des élèves</p>
        </div>`;
        return;
    }

    // Check existing attendance for this date
    const allAbsences = await getAbsences();
    const todayKey = `${currentSchoolId}_${currentClassId}_${date}`;
    const existing = Object.entries(allAbsences)
        .filter(([id]) => id.startsWith(todayKey))
        .reduce((acc, [id, data]) => { acc[data.studentName] = data.status; return acc; }, {});

    const dateFormatted = new Date(date).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

    el.innerHTML = `
        <div style="background:white;border-radius:var(--radius);padding:20px;box-shadow:var(--shadow-sm)">
            <p style="text-align:center;color:var(--text-light);margin-bottom:20px;font-size:15px">
                📅 ${dateFormatted} — ${classData?.name || "Ma classe"}
            </p>
            <div id="attendance-rows">
                ${students.sort().map((name, i) => {
                    const status = existing[name] || "present";
                    return `<div class="attendance-row" id="row-${i}">
                        <span class="attendance-name">${i+1}. ${name}</span>
                        <div class="attendance-btns">
                            <button class="att-btn present ${status==='present'?'active':''}"
                                onclick="setStatus(${i}, 'present', '${name.replace(/'/g,"\\'")}')">✅ حاضر</button>
                            <button class="att-btn absent ${status==='absent'?'active':''}"
                                onclick="setStatus(${i}, 'absent', '${name.replace(/'/g,"\\'")}')">❌ غائب</button>
                        </div>
                    </div>`;
                }).join("")}
            </div>
            <div style="display:flex;gap:10px;margin-top:20px;justify-content:center">
                <button onclick="saveAttendance('${date}')" class="btn-admin-add" style="flex:2">
                    💾 حفظ الغياب
                </button>
                <button onclick="markAllPresent()" class="btn-sm-add" style="background:var(--green)">
                    ✅ الكل حاضر
                </button>
            </div>
        </div>
    `;
};

// Store temp attendance state
let tempAttendance = {};

window.setStatus = (index, status, name) => {
    tempAttendance[name] = status;
    const row = document.getElementById("row-" + index);
    if (!row) return;
    row.querySelectorAll(".att-btn").forEach(b => b.classList.remove("active"));
    row.querySelector(".att-btn." + status).classList.add("active");
};

window.markAllPresent = () => {
    document.querySelectorAll(".att-btn.present").forEach(btn => {
        btn.classList.add("active");
        btn.closest(".attendance-row")?.querySelector(".att-btn.absent")?.classList.remove("active");
    });
    // Update tempAttendance
    document.querySelectorAll(".attendance-row").forEach(row => {
        const nameEl = row.querySelector(".attendance-name");
        if (nameEl) {
            const name = nameEl.textContent.replace(/^\d+\.\s/, "").trim();
            tempAttendance[name] = "present";
        }
    });
};

window.saveAttendance = async (date) => {
    // Collect current state from UI
    const rows = document.querySelectorAll(".attendance-row");
    const attendance = {};
    rows.forEach(row => {
        const nameEl = row.querySelector(".attendance-name");
        const activeBtn = row.querySelector(".att-btn.active");
        if (nameEl && activeBtn) {
            const name = nameEl.textContent.replace(/^\d+\.\s/, "").trim();
            attendance[name] = activeBtn.classList.contains("present") ? "present" : "absent";
        }
    });

    // Delete old records for this date first
    const allAbsences = await getAbsences();
    const todayKey = `${currentSchoolId}_${currentClassId}_${date}`;
    for (const [id] of Object.entries(allAbsences).filter(([id]) => id.startsWith(todayKey))) {
        await deleteAbsence(id);
    }

    // Save new records
    for (const [name, status] of Object.entries(attendance)) {
        const id = `${currentSchoolId}_${currentClassId}_${date}_${name.replace(/\s/g,"_")}`;
        await saveAbsence(id, {
            studentName: name,
            status,
            date,
            schoolId: currentSchoolId,
            classId: currentClassId,
            teacherId: currentUser,
            savedAt: new Date().toISOString()
        });
    }

    const absentCount = Object.values(attendance).filter(s => s === "absent").length;
    alert(`✅ Appel sauvegardé !\n❌ ${absentCount} absent(s) sur ${Object.keys(attendance).length} élèves`);
    tempAttendance = {};
    await loadAttendanceHistory();
};

// ====== PROF - ATTENDANCE HISTORY ======
async function loadAttendanceHistory() {
    const el = document.getElementById("attendance-history");
    if (!el) return;

    const allAbsences = await getAbsences();
    const mine = Object.entries(allAbsences)
        .filter(([, d]) => d.schoolId === currentSchoolId && d.classId === currentClassId);

    if (mine.length === 0) { el.innerHTML = ""; return; }

    // Group by date
    const byDate = {};
    mine.forEach(([, d]) => {
        if (!byDate[d.date]) byDate[d.date] = [];
        byDate[d.date].push(d);
    });

    const sortedDates = Object.keys(byDate).sort().reverse().slice(0, 10);

    el.innerHTML = `
        <h3 style="color:var(--text);margin-bottom:12px;font-size:18px">📋 Historique récent</h3>
        ${sortedDates.map(date => {
            const records = byDate[date];
            const absent = records.filter(r => r.status === "absent");
            const total = records.length;
            const dateFormatted = new Date(date).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
            return `<div class="history-row" onclick="showDateDetails('${date}')">
                <span class="history-date">📅 ${dateFormatted}</span>
                <span class="history-stats">
                    <span style="color:var(--green)">✅ ${total - absent.length}</span>
                    <span style="color:var(--primary);margin-right:8px">❌ ${absent.length}</span>
                </span>
                ${absent.length > 0 ? `<div class="history-absent">${absent.map(a => a.studentName).join(" • ")}</div>` : ""}
            </div>`;
        }).join("")}
    `;
}

window.showDateDetails = async (date) => {
    const allAbsences = await getAbsences();
    const records = Object.values(allAbsences)
        .filter(d => d.schoolId === currentSchoolId && d.classId === currentClassId && d.date === date);
    const absent = records.filter(r => r.status === "absent");
    const dateFormatted = new Date(date).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    if (absent.length === 0) {
        alert(`📅 ${dateFormatted}\n\n✅ Tous les élèves étaient présents !`);
    } else {
        alert(`📅 ${dateFormatted}\n\n❌ Absents (${absent.length}) :\n${absent.map(a => "• " + a.studentName).join("\n")}`);
    }
};

// ====== DIRECTEUR - INIT ABSENCES ======
async function initDirectorAbsences() {
    // Set current month
    const monthInput = document.getElementById("sa-absence-month");
    if (monthInput && !monthInput.value) {
        monthInput.value = new Date().toISOString().slice(0, 7);
    }
    // Populate class filter
    const sel = document.getElementById("sa-absence-class-filter");
    if (sel) {
        sel.innerHTML = `<option value="all">📚 ${bi("كلّ الفصول", "allClasses")}</option>`;
        const snap = await getDoc(doc(db, "ecoles", currentSchoolId));
        const school = snap.data();
        if (school?.classes) {
            Object.entries(school.classes).forEach(([id, cl]) => {
                sel.innerHTML += `<option value="${id}">${cl.name}</option>`;
            });
        }
    }
    await loadDirectorAbsences();
}

window.loadDirectorAbsences = async () => {
    const el = document.getElementById("director-absences-content");
    if (!el) return;
    el.innerHTML = "<div style='text-align:center;padding:20px;color:#777'>⏳ Chargement...</div>";

    const classFilter = document.getElementById("sa-absence-class-filter")?.value || "all";
    const month = document.getElementById("sa-absence-month")?.value || new Date().toISOString().slice(0, 7);

    const allAbsences = await getAbsences();
    const schoolSnap = await getDoc(doc(db, "ecoles", currentSchoolId));
    const school = schoolSnap.data();

    // Filter by school + month + class
    let records = Object.values(allAbsences).filter(d =>
        d.schoolId === currentSchoolId &&
        d.date?.startsWith(month) &&
        (classFilter === "all" || d.classId === classFilter)
    );

    if (records.length === 0) {
        el.innerHTML = `<div style="text-align:center;padding:30px;color:#777">
            <div style="font-size:50px">📅</div>
            <p style="margin-top:10px">Aucune absence enregistrée pour cette période</p>
        </div>`;
        return;
    }

    // Summary stats
    const totalAbsences = records.filter(r => r.status === "absent").length;
    const uniqueStudents = [...new Set(records.map(r => r.studentName))].length;
    const uniqueDates = [...new Set(records.map(r => r.date))].length;

    // Group by student
    const byStudent = {};
    records.forEach(r => {
        if (!byStudent[r.studentName]) byStudent[r.studentName] = { classId: r.classId, absences: [], presents: 0 };
        if (r.status === "absent") byStudent[r.studentName].absences.push(r.date);
        else byStudent[r.studentName].presents++;
    });

    const classNames = school?.classes || {};

    el.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin-bottom:20px">
            <div class="summary-card"><div class="s-num">${uniqueDates}</div><div class="s-label">${bi("أيام الدراسة","statCourseDays")}</div></div>
            <div class="summary-card"><div class="s-num">${uniqueStudents}</div><div class="s-label">${bi("الطلاب المعنيون","statStudentsConcerned")}</div></div>
            <div class="summary-card"><div class="s-num" style="color:var(--primary)">${totalAbsences}</div><div class="s-label">${bi("مجموع الغيابات","statTotalAbsences")}</div></div>
        </div>
        <div class="teacher-table-wrap">
            <table class="teacher-table">
                <thead>
                    <tr>
                        <th>👤 Élève</th>
                        <th>📚 Classe</th>
                        <th>❌ Nb absences</th>
                        <th>📅 Dates des absences</th>
                    </tr>
                </thead>
                <tbody>
                    ${Object.entries(byStudent)
                        .sort((a,b) => b[1].absences.length - a[1].absences.length)
                        .map(([name, data]) => `
                        <tr>
                            <td><strong>${name}</strong></td>
                            <td>${classNames[data.classId]?.name || "?"}</td>
                            <td>
                                <span style="background:${data.absences.length > 3 ? '#fff0f0' : '#fff8e0'};
                                    color:${data.absences.length > 3 ? 'var(--primary)' : '#e67e22'};
                                    padding:4px 12px;border-radius:20px;font-weight:700;font-size:14px">
                                    ${data.absences.length} absence(s)
                                </span>
                            </td>
                            <td style="font-size:13px;color:#888;direction:ltr">
                                ${data.absences.map(d => new Date(d).toLocaleDateString("fr-FR", {day:"numeric",month:"short"})).join(", ")}
                            </td>
                        </tr>
                    `).join("")}
                </tbody>
            </table>
        </div>
    `;
};

window.exportAbsences = async () => {
    const month = document.getElementById("sa-absence-month")?.value || new Date().toISOString().slice(0, 7);
    const allAbsences = await getAbsences();
    const schoolSnap = await getDoc(doc(db, "ecoles", currentSchoolId));
    const school = schoolSnap.data();

    const records = Object.values(allAbsences).filter(d =>
        d.schoolId === currentSchoolId && d.date?.startsWith(month) && d.status === "absent"
    );

    const BOM = "\uFEFF";
    const rows = [["Élève", "Classe", "Date", "Statut"]];
    records.sort((a,b) => a.date.localeCompare(b.date)).forEach(r => {
        const cls = school?.classes?.[r.classId]?.name || "?";
        rows.push([r.studentName, cls, new Date(r.date).toLocaleDateString("fr-FR"), "Absent"]);
    });

    downloadTable(rows, `absences_${month}`, "Absences");
};

// ============================================
//  GRAPHIQUES VISUELS - Chart.js
// ============================================

// Store chart instances to destroy before redraw
const chartInstances = {};

function destroyChart(id) {
    if (chartInstances[id]) {
        chartInstances[id].destroy();
        delete chartInstances[id];
    }
}

const chartColors = [
    '#FF6B6B','#4ECDC4','#A29BFE','#fd79a8','#FDCB6E',
    '#6BCB77','#74b9ff','#ff7675','#a29bfe','#55efc4'
];

// ====== PROF : Barres progression élèves ======
function drawStudentsBarChart(students) {
    destroyChart('chart-students-bar');
    const canvas = document.getElementById('chart-students-bar');
    if (!canvas || students.length === 0) return;

    const labels = students.map(([id, d]) => extractStudentName(id, d.schoolId, d.classId).substring(0, 12));
    const data   = students.map(([,d]) => Math.round(d.learned.length / lettres.length * 100));
    const colors = data.map(v => v >= 80 ? '#6BCB77' : v >= 50 ? '#FDCB6E' : '#FF6B6B');

    chartInstances['chart-students-bar'] = new Chart(canvas, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Progression (%)',
                data,
                backgroundColor: colors,
                borderRadius: 8,
                borderSkipped: false
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: { label: ctx => `${ctx.parsed.y}% des lettres apprises` }
                }
            },
            scales: {
                y: {
                    beginAtZero: true, max: 100,
                    ticks: { callback: v => v + '%' },
                    grid: { color: '#f0f0f0' }
                },
                x: { grid: { display: false } }
            }
        }
    });
}

// ====== PROF : Donut état de la classe ======
function drawClassDonutChart(students, avg) {
    destroyChart('chart-class-donut');
    const canvas = document.getElementById('chart-class-donut');
    if (!canvas) return;

    const finished  = students.filter(([,d]) => d.learned.length === lettres.length).length;
    const inProgress= students.filter(([,d]) => d.learned.length > 0 && d.learned.length < lettres.length).length;
    const notStarted= students.filter(([,d]) => d.learned.length === 0).length;

    chartInstances['chart-class-donut'] = new Chart(canvas, {
        type: 'doughnut',
        data: {
            labels: ['✅ Terminé', '📖 En cours', '⏳ Pas commencé'],
            datasets: [{
                data: [finished, inProgress, notStarted],
                backgroundColor: ['#6BCB77','#FDCB6E','#FF6B6B'],
                borderWidth: 3,
                borderColor: '#fff'
            }]
        },
        options: {
            responsive: true,
            cutout: '65%',
            plugins: {
                legend: { position: 'bottom', labels: { font: { size: 13 }, padding: 15 } },
                tooltip: { callbacks: { label: ctx => `${ctx.label}: ${ctx.parsed} élève(s)` } }
            }
        },
        plugins: [{
            id: 'centerText',
            beforeDraw(chart) {
                const { width, height, ctx } = chart;
                ctx.restore();
                ctx.font = 'bold 28px Arial';
                ctx.fillStyle = '#333';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(avg + '%', width / 2, height / 2 - 10);
                ctx.font = '13px Arial';
                ctx.fillStyle = '#888';
                ctx.fillText('moyenne', width / 2, height / 2 + 18);
                ctx.save();
            }
        }]
    });
}

// ====== DIRECTEUR : Barres par classe ======
function drawClassesBarChart(students, school) {
    destroyChart('chart-classes');
    const canvas = document.getElementById('chart-classes');
    if (!canvas || !school?.classes) return;

    const classes = Object.entries(school.classes);
    const labels  = classes.map(([,cl]) => cl.name);
    const data    = classes.map(([cid]) => {
        const cls = students.filter(([,d]) => d.classId === cid);
        return cls.length > 0
            ? Math.round(cls.reduce((a,[,d]) => a + d.learned.length / lettres.length * 100, 0) / cls.length)
            : 0;
    });

    chartInstances['chart-classes'] = new Chart(canvas, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Progression moyenne (%)',
                data,
                backgroundColor: chartColors.slice(0, classes.length),
                borderRadius: 10,
                borderSkipped: false
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { display: false },
                tooltip: { callbacks: { label: ctx => `Moyenne: ${ctx.parsed.y}%` } }
            },
            scales: {
                y: { beginAtZero: true, max: 100, ticks: { callback: v => v + '%' }, grid: { color: '#f0f0f0' } },
                x: { grid: { display: false } }
            }
        }
    });
}

// ====== DIRECTEUR : Barres Coran par classe ======
function drawClassesQuranChart(students, school) {
    destroyChart('chart-classes-quran');
    const canvas = document.getElementById('chart-classes-quran');
    if (!canvas || !school?.classes) return;

    const classes = Object.entries(school.classes);
    const labels  = classes.map(([,cl]) => cl.name);
    const data    = classes.map(([cid]) => {
        const cls = students.filter(([,d]) => d.classId === cid);
        return cls.length > 0
            ? Math.round(cls.reduce((a,[,d]) => a + quranPct(d), 0) / cls.length)
            : 0;
    });

    chartInstances['chart-classes-quran'] = new Chart(canvas, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Progression Coran (%)',
                data,
                backgroundColor: '#43e97b',
                borderRadius: 10,
                borderSkipped: false
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { display: false },
                tooltip: { callbacks: { label: ctx => `Moyenne: ${ctx.parsed.y}%` } }
            },
            scales: {
                y: { beginAtZero: true, max: 100, ticks: { callback: v => v + '%' }, grid: { color: '#f0f0f0' } },
                x: { grid: { display: false } }
            }
        }
    });
}

// ====== DIRECTEUR : Donut école ======
function drawSchoolDonutChart(students, avg, finished) {
    destroyChart('chart-school-donut');
    const canvas = document.getElementById('chart-school-donut');
    if (!canvas) return;

    const inProgress = students.filter(([,d]) => d.learned.length > 0 && d.learned.length < lettres.length).length;
    const notStarted = students.filter(([,d]) => d.learned.length === 0).length;

    chartInstances['chart-school-donut'] = new Chart(canvas, {
        type: 'doughnut',
        data: {
            labels: ['✅ Terminé', '📖 En cours', '⏳ Pas commencé'],
            datasets: [{
                data: [finished, inProgress, notStarted],
                backgroundColor: ['#6BCB77','#4ECDC4','#FF6B6B'],
                borderWidth: 3,
                borderColor: '#fff'
            }]
        },
        options: {
            responsive: true,
            cutout: '65%',
            plugins: {
                legend: { position: 'bottom', labels: { font: { size: 13 }, padding: 15 } },
                tooltip: { callbacks: { label: ctx => `${ctx.label}: ${ctx.parsed} élève(s)` } }
            }
        },
        plugins: [{
            id: 'centerText',
            beforeDraw(chart) {
                const { width, height, ctx } = chart;
                ctx.restore();
                ctx.font = 'bold 28px Arial';
                ctx.fillStyle = '#333';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(avg + '%', width / 2, height / 2 - 10);
                ctx.font = '13px Arial';
                ctx.fillStyle = '#888';
                ctx.fillText('école', width / 2, height / 2 + 18);
                ctx.save();
            }
        }]
    });
}

// ====== LETTRES DIFFICILES (Prof + Directeur) ======
// Seuils choisis pour que ce graphique reste honnête statistiquement :
// - il faut un minimum d'élèves pour qu'une tendance "difficulté commune" ait un sens
// - une lettre n'est retenue que si une part significative des élèves bute encore dessus
//   (pas juste 1 élève en retard sur une lettre que les autres ont simplement pas encore atteinte)
const MIN_STUDENTS_FOR_DIFFICULTY_CHART = 5;
const MIN_FAIL_PERCENT_FOR_DIFFICULTY_CHART = 30;

function showDifficultyChartMessage(canvas, text) {
    destroyChart(canvas.id);
    canvas.style.display = "none";
    let msg = canvas.parentElement.querySelector(".difficulty-chart-msg");
    if (!msg) {
        msg = document.createElement("p");
        msg.className = "difficulty-chart-msg";
        msg.style.cssText = "color:#777;text-align:center;padding:30px 10px;font-size:14px";
        canvas.parentElement.appendChild(msg);
    }
    msg.textContent = text;
    msg.style.display = "block";
}

function drawLettersHardChart(students, canvasId) {
    destroyChart(canvasId);
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const existingMsg = canvas.parentElement.querySelector(".difficulty-chart-msg");

    if (students.length === 0) return;

    if (students.length < MIN_STUDENTS_FOR_DIFFICULTY_CHART) {
        showDifficultyChartMessage(canvas, bi(
            `👥 عدد التلاميذ قليل جدًا (${students.length}) لتحليل موثوق — يلزم ${MIN_STUDENTS_FOR_DIFFICULTY_CHART} تلاميذ على الأقل`,
            "tooFewStudentsForDifficulty"
        ));
        return;
    }

    // Compte, pour chaque lettre, le % d'élèves qui ne l'ont pas encore apprise
    const failCount = new Array(lettres.length).fill(0);
    students.forEach(([,d]) => {
        lettres.forEach((_,i) => { if (!d.learned.includes(i)) failCount[i]++; });
    });
    const failPercent = failCount.map(c => Math.round(c / students.length * 100));

    // Ne garder que les lettres où une part significative des élèves bute réellement dessus
    const indexed = failPercent.map((pct, i) => ({ letter: lettres[i].l, pct }))
        .filter(t => t.pct >= MIN_FAIL_PERCENT_FOR_DIFFICULTY_CHART);
    const top = indexed.sort((a,b) => b.pct - a.pct).slice(0, 14);

    if (top.length === 0) {
        canvas.style.display = "none";
        if (existingMsg) existingMsg.remove();
        const msg = document.createElement("p");
        msg.className = "difficulty-chart-msg";
        msg.style.cssText = "color:#43e97b;text-align:center;padding:30px 10px;font-size:14px;font-weight:700";
        msg.textContent = bi("👏 لا توجد صعوبة مشتركة ملحوظة حاليًا", "noCommonDifficulty");
        canvas.parentElement.appendChild(msg);
        return;
    }

    canvas.style.display = "";
    if (existingMsg) existingMsg.remove();

    const colors = top.map(t => {
        const heat = t.pct / 100;
        const r = Math.round(255 * heat);
        const g = Math.round(200 * (1 - heat));
        return `rgba(${r},${g},80,0.8)`;
    });

    chartInstances[canvasId] = new Chart(canvas, {
        type: 'bar',
        data: {
            labels: top.map(t => t.letter),
            datasets: [{
                label: "% d'élèves n'ayant pas encore appris",
                data: top.map(t => t.pct),
                backgroundColor: colors,
                borderRadius: 6,
                borderSkipped: false
            }]
        },
        options: {
            responsive: true,
            indexAxis: 'x',
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: ctx => `${ctx.parsed.y}% des élèves n'ont pas encore appris cette lettre`
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    min: 0, max: 100,
                    ticks: { callback: v => v + "%" },
                    grid: { color: '#f0f0f0' }
                },
                x: {
                    ticks: { font: { size: 18, family: 'Tajawal, Arial', weight: 'bold' } },
                    grid: { display: false }
                }
            }
        }
    });
}

// ============================================
//  SUPER ADMIN - RESET & NETTOYAGE
// ============================================

// Supprimer un élève depuis Super Admin
window.supDeleteStudent = async (id) => {
    const snap2 = await getDoc(doc(db,"eleves",id));
    const d2 = snap2.exists() ? snap2.data() : {};
    const name = extractStudentName(id, d2.schoolId, d2.classId);
    if (!confirm(`Supprimer l'élève "${name}" ?`)) return;
    await deleteDoc(doc(db, "eleves", id));
    await supLoadStats();
};

// Réinitialiser TOUTES les données élèves
window.resetAllData = async () => {
    if (!confirm("⚠️ ATTENTION !\n\nCela va supprimer TOUTES les données de TOUS les élèves de TOUTES les écoles.\n\nCette action est IRRÉVERSIBLE !\n\nÊtes-vous absolument sûr ?")) return;
    if (!confirm("Dernière confirmation — supprimer toutes les données ?")) return;

    const all = await getAllStudents();
    let count = 0;
    for (const id of Object.keys(all)) {
        await deleteDoc(doc(db, "eleves", id));
        count++;
    }
    // Also clean absences and submissions
    const absSnap = await getDocs(collection(db, "absences"));
    absSnap.forEach(async d => await deleteDoc(doc(db, "absences", d.id)));
    const subSnap = await getDocs(collection(db, "soumissions"));
    subSnap.forEach(async d => await deleteDoc(doc(db, "soumissions", d.id)));
    const exSnap = await getDocs(collection(db, "exercices"));
    exSnap.forEach(async d => await deleteDoc(doc(db, "exercices", d.id)));

    alert(`✅ Réinitialisation terminée !\n${count} élève(s) supprimé(s).`);
    await supLoadStats();
};

// Nettoyer uniquement les données invalides (sans école ou classe reconnue)
window.resetOrphanStudents = async () => {
    const all = await getAllStudents();
    const schools = await getSchools();

    const orphans = Object.entries(all).filter(([, data]) => {
        const school = schools[data.schoolId];
        const classExists = school?.classes?.[data.classId];
        return !school || !classExists;
    });

    if (orphans.length === 0) {
        alert("✅ Aucune donnée invalide trouvée !");
        return;
    }

    if (!confirm(`🧹 ${orphans.length} élève(s) avec données invalides trouvé(s).\n\nVoulez-vous les supprimer ?`)) return;

    for (const [id] of orphans) {
        await deleteDoc(doc(db, "eleves", id));
    }

    alert(`✅ ${orphans.length} donnée(s) invalide(s) supprimée(s) !`);
    await supLoadStats();
};

// ============================================
//  VOCABULAIRE - 50 MOTS
// ============================================

// Emoji mapping for vocab words without images
function getVocabEmoji(id) {
    const emojiMap = {
        // Family
        v29:"👨", v30:"👩", v31:"👦", v32:"👧", v33:"👴", v34:"👵",
        // Colors - no emoji needed (color circles)
        v35:"🔴", v36:"🔵", v37:"🟢", v38:"🟡", v39:"⚪", v40:"⚫",
        // Body
        v41:"👤", v42:"👁️", v43:"👃", v44:"👄", v45:"🦵",
        // House
        v46:"🚪", v47:"🪑", v48:"🪞", v49:"🪟", v50:"🛏️",
        // Letters - use existing images
    };
    return emojiMap[id] || "📖";
}

window.getVocabEmoji = getVocabEmoji; // utilisé quand une image de mot est introuvable

const vocabulaire = [
    // ===== LETTRES (28 mots existants) =====
    { id:"v01", cat:"letters", mot:"أَسَد",    trad_fr:"Lion",       trad_nl:"Leeuw",      img:"images/lion.jpg",     son:"sons/alif.mp3",  lettre:"ا" },
    { id:"v02", cat:"letters", mot:"بَطَّة",   trad_fr:"Canard",     trad_nl:"Eend",       img:"images/duck.png",     son:"sons/ba.mp3",    lettre:"ب" },
    { id:"v03", cat:"letters", mot:"تُفَّاحَة", trad_fr:"Pomme",      trad_nl:"Appel",      img:"images/appel.png",    son:"sons/ta.mp3",    lettre:"ت" },
    { id:"v04", cat:"letters", mot:"ثَعْلَب",  trad_fr:"Renard",     trad_nl:"Vos",        img:"images/renard.jpg",   son:"sons/tha.mp3",   lettre:"ث" },
    { id:"v05", cat:"letters", mot:"جَمَل",    trad_fr:"Chameau",    trad_nl:"Kameel",     img:"images/jamal.png",    son:"sons/jim.mp3",   lettre:"ج" },
    { id:"v06", cat:"letters", mot:"حِصَان",   trad_fr:"Cheval",     trad_nl:"Paard",      img:"images/hissan.png",   son:"sons/ha.mp3",    lettre:"ح" },
    { id:"v07", cat:"letters", mot:"خَرُوف",   trad_fr:"Mouton",     trad_nl:"Schaap",     img:"images/kharouf.png",  son:"sons/kha.mp3",   lettre:"خ" },
    { id:"v08", cat:"letters", mot:"دُبّ",     trad_fr:"Ours",       trad_nl:"Beer",       img:"images/Dob.png",      son:"sons/dal.mp3",   lettre:"د" },
    { id:"v09", cat:"letters", mot:"ذِئْب",    trad_fr:"Loup",       trad_nl:"Wolf",       img:"images/dhib.png",     son:"sons/dhal.mp3",  lettre:"ذ" },
    { id:"v10", cat:"letters", mot:"رُمَّان",   trad_fr:"Grenade",    trad_nl:"Granaatappel",img:"images/roman.png",  son:"sons/ra.mp3",    lettre:"ر" },
    { id:"v11", cat:"letters", mot:"زَرَافَة",  trad_fr:"Girafe",     trad_nl:"Giraf",      img:"images/zarafa.png",   son:"sons/za.mp3",    lettre:"ز" },
    { id:"v12", cat:"letters", mot:"سَمَكَة",   trad_fr:"Poisson",    trad_nl:"Vis",        img:"images/samaka.png",   son:"sons/sin.mp3",   lettre:"س" },
    { id:"v13", cat:"letters", mot:"شَمْس",    trad_fr:"Soleil",     trad_nl:"Zon",        img:"images/shams.png",    son:"sons/shin.mp3",  lettre:"ش" },
    { id:"v14", cat:"letters", mot:"صَقْر",    trad_fr:"Faucon",     trad_nl:"Valk",       img:"images/saqr.png",     son:"sons/sad.mp3",   lettre:"ص" },
    { id:"v15", cat:"letters", mot:"ضِفْدَع",  trad_fr:"Grenouille", trad_nl:"Kikker",     img:"images/dofda3.png",   son:"sons/dad.mp3",   lettre:"ض" },
    { id:"v16", cat:"letters", mot:"طَائِرَة",  trad_fr:"Avion",      trad_nl:"Vliegtuig",  img:"images/ta2ira.png",   son:"sons/ta2.mp3",   lettre:"ط" },
    { id:"v17", cat:"letters", mot:"ظَرْف",    trad_fr:"Enveloppe",  trad_nl:"Envelop",    img:"images/zarf.png",     son:"sons/za2.mp3",   lettre:"ظ" },
    { id:"v18", cat:"letters", mot:"عِنَب",    trad_fr:"Raisin",     trad_nl:"Druif",      img:"images/ainab.png",    son:"sons/ain.mp3",   lettre:"ع" },
    { id:"v19", cat:"letters", mot:"غَزَال",   trad_fr:"Gazelle",    trad_nl:"Gazelle",    img:"images/ghazal.png",   son:"sons/ghain.mp3", lettre:"غ" },
    { id:"v20", cat:"letters", mot:"فِيل",     trad_fr:"Éléphant",   trad_nl:"Olifant",    img:"images/feel.png",     son:"sons/fa.mp3",    lettre:"ف" },
    { id:"v21", cat:"letters", mot:"قَلَم",    trad_fr:"Stylo",      trad_nl:"Pen",        img:"images/qalam.png",    son:"sons/qaf.mp3",   lettre:"ق" },
    { id:"v22", cat:"letters", mot:"كِتَاب",   trad_fr:"Livre",      trad_nl:"Boek",       img:"images/kitab.png",    son:"sons/kaf.mp3",   lettre:"ك" },
    { id:"v23", cat:"letters", mot:"لَيْمُون",  trad_fr:"Citron",     trad_nl:"Citroen",    img:"images/laymoun.png",  son:"sons/lam.mp3",   lettre:"ل" },
    { id:"v24", cat:"letters", mot:"مَوْز",    trad_fr:"Banane",     trad_nl:"Banaan",     img:"images/mouz.png",     son:"sons/mim.mp3",   lettre:"م" },
    { id:"v25", cat:"letters", mot:"نَمِر",    trad_fr:"Tigre",      trad_nl:"Tijger",     img:"images/namir.png",    son:"sons/noun.mp3",  lettre:"ن" },
    { id:"v26", cat:"letters", mot:"هُدْهُد",   trad_fr:"Huppe",      trad_nl:"Hop",        img:"images/hodhod.png",   son:"sons/ha2.mp3",   lettre:"هـ" },
    { id:"v27", cat:"letters", mot:"وَرْدَة",   trad_fr:"Rose",       trad_nl:"Roos",       img:"images/warda.png",    son:"sons/waw.mp3",   lettre:"و" },
    { id:"v28", cat:"letters", mot:"يَد",      trad_fr:"Main",       trad_nl:"Hand",       img:"images/yad.png",      son:"sons/ya.mp3",    lettre:"ي" },

    // ===== FAMILLE (6 mots) =====
    { id:"v29", cat:"family", mot:"أَب",      trad_fr:"Père",       trad_nl:"Vader",      img:"images/vocab/ab.png",     son:"sons/vocab/ab.mp3",     lettre:"" },
    { id:"v30", cat:"family", mot:"أُمّ",     trad_fr:"Mère",       trad_nl:"Moeder",     img:"images/vocab/omm.png",    son:"sons/vocab/omm.mp3",    lettre:"" },
    { id:"v31", cat:"family", mot:"أَخ",      trad_fr:"Frère",      trad_nl:"Broer",      img:"images/vocab/akh.png",    son:"sons/vocab/akh.mp3",    lettre:"" },
    { id:"v32", cat:"family", mot:"أُخْت",    trad_fr:"Sœur",       trad_nl:"Zus",        img:"images/vocab/okht.png",   son:"sons/vocab/okht.mp3",   lettre:"" },
    { id:"v33", cat:"family", mot:"جَدّ",     trad_fr:"Grand-père", trad_nl:"Grootvader", img:"images/vocab/jadd.png",   son:"sons/vocab/jadd.mp3",   lettre:"" },
    { id:"v34", cat:"family", mot:"جَدَّة",   trad_fr:"Grand-mère", trad_nl:"Grootmoeder",img:"images/vocab/jadda.png",  son:"sons/vocab/jadda.mp3",  lettre:"" },

    // ===== COULEURS (6 mots) =====
    { id:"v35", cat:"colors", mot:"أَحْمَر",   trad_fr:"Rouge",      trad_nl:"Rood",       img:"images/vocab/rouge.png",  son:"sons/vocab/ahmar.mp3",  color:"#FF0000", lettre:"" },
    { id:"v36", cat:"colors", mot:"أَزْرَق",   trad_fr:"Bleu",       trad_nl:"Blauw",      img:"images/vocab/bleu.png",   son:"sons/vocab/azraq.mp3",  color:"#0000FF", lettre:"" },
    { id:"v37", cat:"colors", mot:"أَخْضَر",   trad_fr:"Vert",       trad_nl:"Groen",      img:"images/vocab/vert.png",   son:"sons/vocab/akhdar.mp3", color:"#00AA00", lettre:"" },
    { id:"v38", cat:"colors", mot:"أَصْفَر",   trad_fr:"Jaune",      trad_nl:"Geel",       img:"images/vocab/jaune.png",  son:"sons/vocab/asfar.mp3",  color:"#FFD700", lettre:"" },
    { id:"v39", cat:"colors", mot:"أَبْيَض",   trad_fr:"Blanc",      trad_nl:"Wit",        img:"images/vocab/blanc.png",  son:"sons/vocab/abyad.mp3",  color:"#FFFFFF", lettre:"" },
    { id:"v40", cat:"colors", mot:"أَسْوَد",   trad_fr:"Noir",       trad_nl:"Zwart",      img:"images/vocab/noir.png",   son:"sons/vocab/aswad.mp3",  color:"#000000", lettre:"" },

    // ===== CORPS HUMAIN (5 mots) =====
    { id:"v41", cat:"body", mot:"رَأْس",     trad_fr:"Tête",       trad_nl:"Hoofd",      img:"images/vocab/ras.png",    son:"sons/vocab/ras.mp3",    lettre:"" },
    { id:"v42", cat:"body", mot:"عَيْن",     trad_fr:"Œil",        trad_nl:"Oog",        img:"images/vocab/ain.png",    son:"sons/vocab/ain2.mp3",   lettre:"" },
    { id:"v43", cat:"body", mot:"أَنْف",     trad_fr:"Nez",        trad_nl:"Neus",       img:"images/vocab/anf.png",    son:"sons/vocab/anf.mp3",    lettre:"" },
    { id:"v44", cat:"body", mot:"فَم",       trad_fr:"Bouche",     trad_nl:"Mond",       img:"images/vocab/fam.png",    son:"sons/vocab/fam.mp3",    lettre:"" },
    { id:"v45", cat:"body", mot:"رِجْل",     trad_fr:"Jambe",      trad_nl:"Been",       img:"images/vocab/rijl.png",   son:"sons/vocab/rijl.mp3",   lettre:"" },

    // ===== MAISON & OBJETS (5 mots) =====
    { id:"v46", cat:"house", mot:"بَاب",     trad_fr:"Porte",      trad_nl:"Deur",       img:"images/vocab/bab.png",    son:"sons/vocab/bab.mp3",    lettre:"" },
    { id:"v47", cat:"house", mot:"كُرْسِي",  trad_fr:"Chaise",     trad_nl:"Stoel",      img:"images/vocab/kursi.png",  son:"sons/vocab/kursi.mp3",  lettre:"" },
    { id:"v48", cat:"house", mot:"طَاوِلَة",  trad_fr:"Table",      trad_nl:"Tafel",      img:"images/vocab/tawila.png", son:"sons/vocab/tawila.mp3", lettre:"" },
    { id:"v49", cat:"house", mot:"نَافِذَة",  trad_fr:"Fenêtre",    trad_nl:"Raam",       img:"images/vocab/nafida.png", son:"sons/vocab/nafida.mp3", lettre:"" },
    { id:"v50", cat:"house", mot:"سَرِير",   trad_fr:"Lit",        trad_nl:"Bed",        img:"images/vocab/sarir.png",  son:"sons/vocab/sarir.mp3",  lettre:"" },
];

// Traductions anglaise et espagnole des 50 mots (le français et le néerlandais sont dans la liste)
const VOCAB_EN_ES = {
    v01:["Lion","León"], v02:["Duck","Pato"], v03:["Apple","Manzana"], v04:["Fox","Zorro"], v05:["Camel","Camello"],
    v06:["Horse","Caballo"], v07:["Sheep","Oveja"], v08:["Bear","Oso"], v09:["Wolf","Lobo"], v10:["Pomegranate","Granada"],
    v11:["Giraffe","Jirafa"], v12:["Fish","Pez"], v13:["Sun","Sol"], v14:["Falcon","Halcón"], v15:["Frog","Rana"],
    v16:["Airplane","Avión"], v17:["Envelope","Sobre"], v18:["Grapes","Uvas"], v19:["Gazelle","Gacela"], v20:["Elephant","Elefante"],
    v21:["Pen","Bolígrafo"], v22:["Book","Libro"], v23:["Lemon","Limón"], v24:["Banana","Plátano"], v25:["Tiger","Tigre"],
    v26:["Hoopoe","Abubilla"], v27:["Rose","Rosa"], v28:["Hand","Mano"], v29:["Father","Padre"], v30:["Mother","Madre"],
    v31:["Brother","Hermano"], v32:["Sister","Hermana"], v33:["Grandfather","Abuelo"], v34:["Grandmother","Abuela"], v35:["Red","Rojo"],
    v36:["Blue","Azul"], v37:["Green","Verde"], v38:["Yellow","Amarillo"], v39:["White","Blanco"], v40:["Black","Negro"],
    v41:["Head","Cabeza"], v42:["Eye","Ojo"], v43:["Nose","Nariz"], v44:["Mouth","Boca"], v45:["Leg","Pierna"],
    v46:["Door","Puerta"], v47:["Chair","Silla"], v48:["Table","Mesa"], v49:["Window","Ventana"], v50:["Bed","Cama"],
};
const VOCAB_FLAGS = { fr:"🇫🇷", nl:"🇧🇪", en:"🇬🇧", es:"🇪🇸" };
function vocabTr(word, lang = currentUILang) {
    if (lang === "fr") return word.trad_fr;
    if (lang === "nl") return word.trad_nl;
    if (lang === "en") return VOCAB_EN_ES[word.id]?.[0] || "";
    if (lang === "es") return VOCAB_EN_ES[word.id]?.[1] || "";
    return ""; // école en arabe seul
}

const catLabels = {
    all: "🌟 الكل", letters: "🔤 الحروف",
    family: "👨‍👩‍👧 العائلة", colors: "🎨 الألوان",
    body: "🧍 الجسم", house: "🏠 المنزل"
};

let currentVocabFilter = "all";

// ====== LOAD VOCAB ======
async function loadVocab() {
    if(!currentUser) return;
    const data = await getStudentData(currentUser);
    const learnedVocab = data.learnedVocab || [];
    renderVocab(currentVocabFilter, learnedVocab);
    updateVocabProgress(learnedVocab);
}

function renderVocab(filter, learnedVocab) {
    const list = filter === "all" ? vocabulaire : vocabulaire.filter(v => v.cat === filter);
    const grid = document.getElementById("vocab-grid");
    if (!grid) return;

    grid.innerHTML = list.map(word => {
        const learned = learnedVocab.includes(word.id);
        const colorStyle = word.color ? `background:${word.color};border:3px solid rgba(0,0,0,0.1)` : "";
        const emoji = getVocabEmoji(word.id);
        return `
        <div class="vocab-card ${learned ? "vocab-learned" : ""}" onclick="openVocabCard('${word.id}')">
            ${learned ? '<div class="vocab-learned-badge">✓</div>' : ""}
            <div class="vocab-img-wrap">
                ${word.color
                    ? `<div style="width:80px;height:80px;border-radius:50%;${colorStyle};margin:0 auto;box-shadow:0 4px 12px rgba(0,0,0,0.15)"></div>`
                    : `<img src="${word.img}" class="vocab-img" alt="${word.mot}"
                        onerror="this.style.display='none';this.parentElement.querySelector('.vocab-emoji-fb') && (this.parentElement.querySelector('.vocab-emoji-fb').style.display='block')"
                      ><div class="vocab-emoji-fb" style="display:none;font-size:50px;line-height:1">${emoji}</div>`
                }
            </div>
            <div class="vocab-word">${word.mot}</div>
            ${vocabTr(word) ? `<div class="vocab-trad">${vocabTr(word)}</div>` : ""}
            ${word.lettre ? `<div class="vocab-lettre-badge">${word.lettre}</div>` : ""}
        </div>`;
    }).join("");
}

function updateVocabProgress(learnedVocab) {
    const pct = Math.round(learnedVocab.length / vocabulaire.length * 100);
    const fill = document.getElementById("vocab-progress-fill");
    const text = document.getElementById("vocab-progress-text");
    if (fill) fill.style.width = pct + "%";
    if (text) text.textContent = learnedVocab.length + " / " + vocabulaire.length + " كلمة تعلّمتها";
}

window.filterVocab = async (filter, btn) => {
    currentVocabFilter = filter;
    document.querySelectorAll(".vocab-filter-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    const data = await getStudentData(currentUser);
    renderVocab(filter, data.learnedVocab || []);
};

// ====== OPEN VOCAB CARD ======
window.openVocabCard = async (id) => {
    const word = vocabulaire.find(v => v.id === id);
    if (!word) return;
    const data = await getStudentData(currentUser);
    const learnedVocab = data.learnedVocab || [];
    const learned = learnedVocab.includes(id);

    const existing = document.getElementById("vocab-modal");
    if (existing) existing.remove();

    const modal = document.createElement("div");
    modal.id = "vocab-modal";
    modal.className = "exercise-modal";
    modal.innerHTML = `
        <div class="exercise-modal-content" style="max-width:360px;text-align:center">
            <div class="exercise-modal-header">
                <h3 style="color:var(--primary);font-size:22px">${catLabels[word.cat]}</h3>
                <button onclick="closeVocabModal()" class="btn-close-modal">✕</button>
            </div>
            <div class="vocab-card-big">
                ${word.color
                    ? `<div style="width:130px;height:130px;border-radius:50%;background:${word.color};border:4px solid rgba(0,0,0,0.1);margin:0 auto 15px;box-shadow:0 8px 24px rgba(0,0,0,0.15)"></div>`
                    : word.cat === "letters"
                        ? `<img src="${word.img}" style="width:150px;height:150px;object-fit:contain;border-radius:20px;margin-bottom:15px" onerror="this.outerHTML='<div style=font-size:80px;margin-bottom:15px>'+getVocabEmoji('${word.id}')+'</div>'">`
                        : `<div style="font-size:90px;margin-bottom:15px">${getVocabEmoji(word.id)}</div>`
                }
                <div style="font-size:52px;font-weight:900;color:var(--primary);font-family:Tajawal,Arial;margin-bottom:8px">${word.mot}</div>
                ${vocabTr(word) ? `<div style="font-size:20px;color:var(--text);margin-bottom:20px">${VOCAB_FLAGS[currentUILang] || ""} ${vocabTr(word)}</div>` : `<div style="margin-bottom:12px"></div>`}
                ${word.lettre ? `<div style="background:#f0eeff;color:var(--purple);padding:6px 16px;border-radius:20px;font-size:16px;display:inline-block;margin-bottom:15px">الحرف : ${word.lettre}</div>` : ""}
            </div>
            <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
                <button onclick="playVocabSound('${word.son}')" class="btn-audio">🔊 استمع</button>
                <button onclick="closeVocabModal(); openRecordingWidget('vocab', '${id}', '${word.mot}', '${word.mot}')" class="btn-audio" style="background:linear-gradient(135deg,#e74c3c,#c0392b)">🎙️ ${biH("سجّل", "qRecord")}</button>
                ${!learned
                    ? `<button onclick="markVocabLearned('${id}')" class="btn-done">✅ تعلّمت هذه الكلمة</button>`
                    : `<div style="color:var(--green);font-weight:700;padding:12px 20px;background:#e8f8ec;border-radius:25px">✅ تعلّمتها!</div>`
                }
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    // Auto play sound
    setTimeout(() => playVocabSound(word.son), 300);
};

window.playVocabSound = async (src) => {
    const word = vocabulaire.find(v => v.son === src);
    const ok = await window.playNormalizedAudio(src);
    if (!ok && word) window.speakArabic(word.mot); // Fichier non trouvé → synthèse vocale en repli
};

window.markVocabLearned = async (id) => {
    const data = await getStudentData(currentUser);
    data.learnedVocab = data.learnedVocab || [];
    if (!data.learnedVocab.includes(id)) {
        data.learnedVocab.push(id);
        data.lastActivity = new Date().toISOString();
        await saveStudentData(currentUser, data);
    }
    closeVocabModal();
    await loadVocab();
};

window.closeVocabModal = () => {
    const m = document.getElementById("vocab-modal");
    if (m) m.remove();
};

// ============================================================
// ===== MODULE CORAN — حروفي =====
// ============================================================

const SURAHS = [
  { id: "fatiha",  name_ar: "الفاتحة",  name_fr: "L'Ouverture",      name_nl: "De Opening",       ayahs: 7,  color: "#667eea" },
  { id: "nas",     name_ar: "الناس",    name_fr: "Les Hommes",       name_nl: "De Mensen",        ayahs: 6,  color: "#43e97b" },
  { id: "falaq",   name_ar: "الفلق",    name_fr: "L'Aube Naissante", name_nl: "De Dageraad",      ayahs: 5,  color: "#4facfe" },
  { id: "ikhlas",  name_ar: "الإخلاص",  name_fr: "La Pureté",        name_nl: "De Oprechtheid",   ayahs: 4,  color: "#f093fb" },
  { id: "masad",   name_ar: "المسد",    name_fr: "Les Fibres",       name_nl: "De Palmvezel",     ayahs: 5,  color: "#ff6b6b" },
  { id: "nasr",    name_ar: "النصر",    name_fr: "Le Secours",       name_nl: "De Overwinning",   ayahs: 3,  color: "#a8edea" },
  { id: "kafirun", name_ar: "الكافرون", name_fr: "Les Infidèles",    name_nl: "De Ongelovigen",   ayahs: 6,  color: "#ffecd2" },
  { id: "kawthar", name_ar: "الكوثر",   name_fr: "L'Abondance",      name_nl: "De Overvloed",     ayahs: 3,  color: "#fa709a" },
  { id: "fil",      name_ar: "الفيل",      name_fr: "L'Éléphant",           name_nl: "De Olifant",         ayahs: 5,  color: "#30cfd0" },
  { id: "humaza",   name_ar: "الهمزة",     name_fr: "Le Calomniateur",      name_nl: "De Lasteraar",       ayahs: 9,  color: "#f6d365" },
  { id: "asr",      name_ar: "العصر",      name_fr: "Le Temps",             name_nl: "De Tijd",            ayahs: 3,  color: "#84fab0" },
  { id: "takathur", name_ar: "التكاثر",    name_fr: "La Course aux richesses", name_nl: "De Wedloop om meer", ayahs: 8,  color: "#ff9a9e" },
  { id: "adiyat",   name_ar: "العاديات",   name_fr: "Les Coursiers",        name_nl: "De Renners",         ayahs: 11, color: "#a1c4fd" },
  { id: "maoun",    name_ar: "الماعون",    name_fr: "L'Ustensile",          name_nl: "Het Gebruiksvoorwerp", ayahs: 6,  color: "#d4a5f9" },
  { id: "quraych",  name_ar: "قريش",       name_fr: "Les Quraychites",      name_nl: "De Qoeraisj",        ayahs: 5,  color: "#ffc3a0" },
  { id: "qari3a",   name_ar: "القارعة",    name_fr: "Le Fracas",            name_nl: "De Verpletterende Slag", ayahs: 10, color: "#c471ed" },
  { id: "zalzala",  name_ar: "الزلزلة",    name_fr: "Le Séisme",            name_nl: "De Aardbeving",      ayahs: 9,  color: "#f77062" },
  { id: "bayina",   name_ar: "البينة",     name_fr: "La Preuve",            name_nl: "Het Duidelijke Bewijs", ayahs: 8,  color: "#43e97b" },
  { id: "qadr",    name_ar: "القدر",    name_fr: "La Destinée",     name_nl: "De Macht",          ayahs: 5,  color: "#6a82fb" },
  { id: "alaq",    name_ar: "العلق",    name_fr: "L'Adhérence",     name_nl: "De Bloedklonter",   ayahs: 20, color: "#fc5c7d" },
  { id: "tine",    name_ar: "التين",    name_fr: "Le Figuier",      name_nl: "De Vijg",           ayahs: 8,  color: "#f7971e" },
  { id: "charh",   name_ar: "الشرح",    name_fr: "L'Ouverture",     name_nl: "De Verruiming",     ayahs: 8,  color: "#38ef7d" },
  { id: "doha",    name_ar: "الضحى",    name_fr: "Le Jour montant", name_nl: "De Ochtendglans",   ayahs: 11, color: "#f6d365" },
  { id: "layl",    name_ar: "الليل",    name_fr: "La Nuit",         name_nl: "De Nacht",          ayahs: 21, color: "#30336b" },
  { id: "chams",   name_ar: "الشمس",    name_fr: "Le Soleil",       name_nl: "De Zon",            ayahs: 15, color: "#ff9a44" },
  { id: "balad",   name_ar: "البلد",    name_fr: "La Cité",         name_nl: "De Stad",           ayahs: 20, color: "#8e54e9" },
  { id: "fajr",    name_ar: "الفجر",    name_fr: "L'Aube",          name_nl: "De Dageraad",       ayahs: 32, color: "#eb3349" },
  { id: "ghachiya",    name_ar: "الغاشية",    name_fr: "L'Enveloppante",         name_nl: "De Overweldigende Gebeurtenis", ayahs: 26, color: "#a18cd1" },
  { id: "a3la",        name_ar: "الأعلى",     name_fr: "Le Très-Haut",           name_nl: "De Allerhoogste",               ayahs: 19, color: "#43cea2" },
  { id: "tariq",       name_ar: "الطارق",     name_fr: "L'Astre Nocturne",       name_nl: "De Nachtelijke Ster",           ayahs: 17, color: "#232526" },
  { id: "bourouj",     name_ar: "البروج",     name_fr: "Les Constellations",     name_nl: "De Sterrenbeelden",             ayahs: 22, color: "#396afc" },
  { id: "inchiqaq",    name_ar: "الانشقاق",   name_fr: "La Déchirure",           name_nl: "De Splijting",                  ayahs: 25, color: "#f7797d" },
  { id: "moutaffifin", name_ar: "المطففين",   name_fr: "Les Fraudeurs",          name_nl: "De Bedriegers",                 ayahs: 36, color: "#7f7fd5" },
  { id: "infitar",     name_ar: "الانفطار",   name_fr: "La Rupture",             name_nl: "Het Openbarsten",               ayahs: 19, color: "#fc4a1a" },
  { id: "takwir",      name_ar: "التكوير",    name_fr: "L'Obscurcissement",      name_nl: "Het Opgerold Worden",           ayahs: 29, color: "#0f2027" },
  { id: "abasa",       name_ar: "عبس",        name_fr: "Il s'est renfrogné",     name_nl: "Hij Fronste",                   ayahs: 42, color: "#f857a6" },
  { id: "naziat",      name_ar: "النازعات",   name_fr: "Les Anges Arracheurs",   name_nl: "De Ontrukkenden",               ayahs: 45, color: "#4568dc" },
  { id: "naba",        name_ar: "النبأ",      name_fr: "La Nouvelle",            name_nl: "De Tijding",                    ayahs: 40, color: "#b06ab3" },
];

let currentSurah = null;
let currentSurahData = null;
let currentQuranMode = "listen";
let currentAyahIndex = 0;
let quranMemorized = {}; // { surahId: [ayahNumbers mémorisés] }

// Charger les données mémorisées depuis Firebase
async function loadQuranProgress() {
  try {
    const data = await getStudentData(currentUser);
    quranMemorized = data.quranMemorized || {};
  } catch(e) {
    quranMemorized = {};
  }
}

async function saveQuranProgress() {
  try {
    const data = await getStudentData(currentUser);
    data.quranMemorized = quranMemorized;
    await saveStudentData(currentUser, data);
  } catch(e) {}
}

// Afficher la liste des sourates
window.showQuranHome = () => {
  document.getElementById("quran-home").classList.remove("hidden");
  document.getElementById("quran-surah-view").classList.add("hidden");
  renderSurahList();
};

function renderSurahList() {
  const el = document.getElementById("quran-surah-list");
  if (!el) return;
  el.innerHTML = quranNamesHtml({ quranMemorized }, true) + SURAHS.map(s => {
    const memorized = (quranMemorized[s.id] || []).length;
    const pct = Math.round((memorized / s.ayahs) * 100);
    return `
      <div class="surah-card ${memorized >= s.ayahs ? "surah-done" : ""}" onclick="openSurah('${s.id}')" style="border-left: 4px solid ${s.color}">
        <div class="surah-card-info">
          <div class="surah-name-row"><span class="surah-name-ar" style="color:${s.color}">${s.name_ar}</span>${surahLatin(s) ? `<bdi class="surah-name-lat">${surahLatin(s)}</bdi>` : ""}</div>
          ${surahMeaning(s) ? `<div class="surah-name-fr"><bdi>${surahMeaning(s)}</bdi></div>` : ""}
          <div class="surah-ayahs">${ayahsCount(s.ayahs)} ${memorized >= s.ayahs ? `<span class="surah-done-tag">✅ ${bi("محفوظة", "qMemorized")}</span>` : ""}</div>
        </div>
        <div class="surah-card-progress">
          <div class="surah-progress-bar">
            <div class="surah-progress-fill" style="width:${pct}%;background:${s.color}"></div>
          </div>
          <div class="surah-progress-text">${memorized}/${s.ayahs}</div>
        </div>
      </div>`;
  }).join("");
}

// Ouvrir une sourate
window.openSurah = async (surahId) => {
  currentSurah = SURAHS.find(s => s.id === surahId);
  if (!currentSurah) return;
  try {
    const res = await fetch(`quran/${surahId}.json`);
    currentSurahData = await res.json();
  } catch(e) {
    alert(bi("تعذّر تحميل السورة", "surahLoadError"));
    return;
  }
  currentAyahIndex = 0;
  currentQuranMode = "listen";
  document.getElementById("quran-home").classList.add("hidden");
  document.getElementById("quran-surah-view").classList.remove("hidden");
  document.getElementById("qsv-name-ar").textContent = currentSurah.name_ar;
  document.getElementById("qsv-name-fr").textContent = [surahLatin(currentSurah), surahMeaning(currentSurah)].filter(Boolean).join(" · ");
  updateQuranProgress();
  renderReciterPicker();
  document.querySelectorAll(".quran-mode-btn").forEach(b => b.classList.remove("active"));
  document.getElementById("qmode-listen").classList.add("active");
  renderListenMode();
};

function updateQuranProgress() {
  const memorized = (quranMemorized[currentSurah.id] || []).length;
  const el = document.getElementById("qsv-progress");
  if (el) el.textContent = memorized + " / " + currentSurah.ayahs;
}

// Retourne la traduction correspondant à la langue de l'école (une seule, pas toutes),
// avec repli sur le français si la langue choisie n'a pas encore de traduction dans le fichier de la sourate.
function getAyahTranslation(ayah) {
  const credits = currentSurahData?.translation_credits || {};
  if (currentUILang === "nl") return { flag: "🇧🇪", text: ayah.dutch };
  if (currentUILang === "fr") return { flag: "🇫🇷", text: ayah.french };
  if (currentUILang === "en" && ayah.english) return { flag: "🇬🇧", text: ayah.english, credit: credits.english };
  if (currentUILang === "es" && ayah.spanish) return { flag: "🇪🇸", text: ayah.spanish, credit: credits.spanish };
  if (currentUILang === "en" || currentUILang === "es") return { flag: "🇫🇷", text: ayah.french, fallbackNote: true };
  return { flag: "🇫🇷", text: ayah.french }; // par défaut si aucune langue d'école choisie
}

// ===== MODE ÉCOUTE =====
function renderListenMode() {
  const ayah = currentSurahData.ayahs[currentAyahIndex];
  const total = currentSurahData.ayahs.length;
  const isFirst = currentAyahIndex === 0;
  const isLast = currentAyahIndex === total - 1;
  const trans = getAyahTranslation(ayah);

  document.getElementById("quran-mode-content").innerHTML = `
    <div class="quran-ayah-card">
      <div class="quran-ayah-number">${ayahNo(ayah.number)}</div>
      <div class="quran-ayah-arabic" style="font-size:1.6em;line-height:2.1">${ayah.arabic}</div>
      <div class="quran-ayah-translation hidden" id="q-translation">
        <div class="q-trans-single" style="font-size:1.4em;line-height:1.7">${trans.flag} ${trans.text}</div>
        ${trans.fallbackNote ? `<div style="font-size:12px;color:#666;margin-top:6px">(Traduction en ${currentUILang==="en"?"anglais":"espagnol"} pas encore disponible — français affiché)</div>` : ""}
        ${trans.credit ? `<div style="font-size:11px;color:#999;margin-top:6px">${currentUILang==="es"?"Traducción":"Translation"} : ${trans.credit}</div>` : ""}
      </div>
      <button onclick="toggleQTranslation()" class="q-trans-btn">💡 ${biH("ماذا تعني؟", "qMeaning")}</button>
    </div>
    <div class="quran-listen-controls">
      <button onclick="repeatAyah()" class="q-btn-repeat">🔁 ${biH("كرّر", "qRepeat")}</button>
      <button onclick="speakAyah()" class="q-btn-listen">🔊 ${biH("استمع", "qListen")}</button>
      <button onclick="openRecordingWidget('quran', '${currentSurah.id}_${ayah.number}', '${currentSurahData.name_ar} — الآية ${ayah.number}', '${ayah.arabic.replace(/'/g, "\\'")}')" class="q-btn-listen" style="background:linear-gradient(135deg,#e74c3c,#c0392b)">🎙️ ${biH("سجّل", "qRecord")}</button>
    </div>
    <div class="quran-nav">
      <button onclick="prevAyah()" class="q-nav-btn" ${isFirst ? "disabled" : ""}>→ ${bi("السابقة","prevAyah")}</button>
      <span class="q-nav-counter">${currentAyahIndex + 1} / ${total}</span>
      <button onclick="nextAyah()" class="q-nav-btn" ${isLast ? "disabled" : ""}>← ${bi("التالية","nextAyah")}</button>
    </div>
    ${isLast ? `<button onclick="setQuranMode('memorize', document.getElementById('qmode-memorize'))" class="q-btn-memorize">🧠 ${biH("انتقل للحفظ", "qGoMemorize")}</button>` : ""}
  `;
  speakAyah();
}

window.toggleQTranslation = () => {
  const el = document.getElementById("q-translation");
  if (el) el.classList.toggle("hidden");
};

// ===== LECTURE AUDIO AVEC VOLUME NORMALISÉ =====
// Analyse le pic sonore de chaque MP3 et ajuste le gain pour que toutes
// les récitations sonnent avec une intensité similaire à la lecture.
const TARGET_PEAK = 0.9; // niveau sonore cible (0 à 1)
const MAX_GAIN = 8;      // ne pas trop amplifier un enregistrement très faible (bruit)
const TARGET_RMS = 0.22; // intensité moyenne visée pour la voix

// Limiteur commun : laisse passer la voix, écrase seulement les pics qui satureraient
function audioOut(ctx) {
  if (ctx._houroufOut) return ctx._houroufOut;
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -6; lim.knee.value = 4; lim.ratio.value = 20; lim.attack.value = 0.003; lim.release.value = 0.15;
  lim.connect(ctx.destination);
  return (ctx._houroufOut = lim);
}
// Rend plus fort un lecteur <audio> (enregistrements des élèves), sans saturer
window.boostPlayer = (el) => {
  if (!el || el._boosted) return; el._boosted = true;
  try {
    const ctx = getAudioCtx();
    const src = ctx.createMediaElementSource(el);
    const g = ctx.createGain(); g.gain.value = 3;
    src.connect(g); g.connect(audioOut(ctx));
  } catch (e) { /* lecture normale si l'amplification n'est pas possible */ }
};

function getAudioCtx() {
  if (!window._houroufAudioCtx) {
    window._houroufAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (window._houroufAudioCtx.state === "suspended") {
    window._houroufAudioCtx.resume();
  }
  return window._houroufAudioCtx;
}

// Charge et prépare un fichier audio (fetch + décodage + calcul du gain) SANS le jouer.
// Permet de précharger le verset suivant pendant que le verset actuel joue encore,
// pour éliminer le temps mort entre deux versets.
function loadNormalizedBuffer(path) {
  return new Promise(async (resolve) => {
    try {
      const ctx = getAudioCtx();
      const response = await fetch(path);
      if (!response.ok) throw new Error("fichier introuvable");
      const arrayBuffer = await response.arrayBuffer();
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer);

      let peak = 0;
      for (let c = 0; c < audioBuffer.numberOfChannels; c++) {
        const data = audioBuffer.getChannelData(c);
        for (let i = 0; i < data.length; i += 25) {
          const abs = Math.abs(data[i]);
          if (abs > peak) peak = abs;
        }
      }
      // 🔊 Volume réglé sur l'intensité MOYENNE de la voix (et pas seulement sur le pic le plus fort),
      // puis un limiteur évite toute saturation : les enregistrements faibles sonnent nettement plus fort.
      let sum = 0, cnt = 0;
      const d0 = audioBuffer.getChannelData(0);
      for (let i = 0; i < d0.length; i += 25) { const a = Math.abs(d0[i]); if (a > 0.02) { sum += a * a; cnt++; } }
      const rms = cnt ? Math.sqrt(sum / cnt) : 0;
      const byRms = rms > 0.005 ? TARGET_RMS / rms : 1;
      const byPeak = peak > 0.01 ? (TARGET_PEAK * 2.2) / peak : 1; // le limiteur absorbe les pics restants
      const gainValue = Math.max(1, Math.min(byRms, byPeak, MAX_GAIN));
      resolve({ audioBuffer, gainValue });
    } catch (err) {
      resolve(null);
    }
  });
}

// Coupe immédiatement toute lecture Coran en cours — à appeler DÈS qu'on décide de lancer un
// nouveau verset, AVANT même de commencer à charger son fichier audio. Sinon, la coupure
// n'intervenait qu'après le téléchargement/décodage du fichier suivant (donc avec retard).
function stopCurrentQuranAudio() {
    if (window._reciterAudio) {
        const a = window._reciterAudio, r = window._reciterResolve;
        window._reciterAudio = null; window._reciterResolve = null;
        try { a.pause(); } catch (e) {}
        if (r) r(true);
    }
    if (window._currentQuranSource) {
        try { window._currentQuranSource.onended = null; window._currentQuranSource.stop(); } catch (e) {}
        window._currentQuranSource = null;
    }
    window.speechSynthesis?.cancel(); // coupe aussi une éventuelle synthèse vocale de secours
}

// Joue un buffer déjà chargé par loadNormalizedBuffer(). Résout à la fin de la lecture.
function playLoadedBuffer(loaded) {
  return new Promise((resolve) => {
    if (!loaded) { resolve(false); return; }
    stopCurrentQuranAudio(); // filet de sécurité si l'appelant ne l'a pas déjà fait plus tôt
    const ctx = getAudioCtx();
    const source = ctx.createBufferSource();
    source.buffer = loaded.audioBuffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = loaded.gainValue;
    source.connect(gainNode);
    gainNode.connect(audioOut(ctx));
    source.onended = () => resolve(true);
    source.start(0);
    window._currentQuranSource = source;
  });
}

// Retourne true si la lecture a réussi, false si le fichier est introuvable/invalide
window.playNormalizedAudio = async function (path) {
  const loaded = await loadNormalizedBuffer(path);
  return playLoadedBuffer(loaded);
};

window.speakAyah = async () => {
  if (!currentSurahData) return;
  stopCurrentQuranAudio(); // coupe l'ancien verset SANS ATTENDRE le chargement du nouveau
  const ayah = currentSurahData.ayahs[currentAyahIndex];
  const ok = await playQuranAyah(ayah.number);
  if (!ok) window.speakArabic(ayah.arabic); // Fichier MP3 non trouvé → synthèse vocale
};

let isRepeatingAyah = false;
window.repeatAyah = async () => {
  if (!currentSurahData || isRepeatingAyah) return;
  isRepeatingAyah = true;
  window.speechSynthesis && window.speechSynthesis.cancel();

  const REPEAT_COUNT = 3;
  const PAUSE_MS = 500;
  const ayah = currentSurahData.ayahs[currentAyahIndex];

  const repeatBtn = document.querySelector(".q-btn-repeat");
  if (repeatBtn) { repeatBtn.disabled = true; repeatBtn.textContent = "🔁 ..."; }

  for (let i = 0; i < REPEAT_COUNT; i++) {
    const ok = await playQuranAyah(ayah.number);
    if (!ok) {
      window.speakArabic(ayah.arabic);
      await new Promise((resolve) => setTimeout(resolve, 1800));
    }
    if (i < REPEAT_COUNT - 1) {
      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    }
  }

  if (repeatBtn) { repeatBtn.disabled = false; repeatBtn.textContent = "🔁 " + bi("كرّر", "qRepeat"); }
  isRepeatingAyah = false;
};



window.nextAyah = () => {
  if (currentAyahIndex < currentSurahData.ayahs.length - 1) {
    currentAyahIndex++;
    renderCurrentMode();
  }
};

window.prevAyah = () => {
  if (currentAyahIndex > 0) {
    currentAyahIndex--;
    renderCurrentMode();
  }
};

// ===== MODE LECTURE =====
function renderReadMode() {
  const content = document.getElementById("quran-mode-content");
  content.innerHTML = `
    <div class="quran-full-surah" dir="rtl">
      <div class="basmala">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>
      ${currentSurahData.ayahs.map((ayah, i) => {
        const memorized = (quranMemorized[currentSurah.id] || []).includes(ayah.number);
        return `
          <div class="quran-full-ayah ${memorized ? 'memorized' : ''}" id="read-ayah-${i}" onclick="selectAyahFromRead(${i})">
            <span class="quran-full-text" style="font-size:1.5em;line-height:2.2">${ayah.arabic}</span>
            <span class="ayah-marker">﴿${ayah.number}﴾</span>
          </div>`;
      }).join("")}
    </div>
    <div id="full-surah-controls">
      <button onclick="speakFullSurah()" class="q-btn-listen" id="btn-speak-full-surah" style="margin-top:16px">🔊 <span id="btn-speak-full-surah-label">${bi("استمع للسورة كاملة","listenFullSurah")}</span></button>
    </div>
  `;
}

window.selectAyahFromRead = (i) => {
  currentAyahIndex = i;
  setQuranMode("listen", document.getElementById("qmode-listen"));
};

// État de lecture de la sourate complète (pause/reprise/arrêt)
window.fullSurahPlayback = { paused: false, stopped: false, playing: false };

function waitWhilePausedFullSurah() {
  return new Promise((resolve) => {
    const check = () => {
      if (!window.fullSurahPlayback.paused) resolve();
      else setTimeout(check, 150);
    };
    check();
  });
}

// ⏸️ / ▶️ Met en pause ou reprend la lecture en cours (garde la position exacte dans le verset)
window.togglePauseFullSurah = () => {
  window.fullSurahPlayback.paused = !window.fullSurahPlayback.paused;
  const ctx = window._houroufAudioCtx;
  if (ctx) { window.fullSurahPlayback.paused ? ctx.suspend() : ctx.resume(); }
  if (window._reciterAudio) { window.fullSurahPlayback.paused ? window._reciterAudio.pause() : window._reciterAudio.play(); }
  const label = document.getElementById("btn-speak-full-surah-label");
  if (label) label.textContent = window.fullSurahPlayback.paused ? bi("متابعة","resumeReading") : bi("إيقاف مؤقت","pauseReading");
  const btn = document.getElementById("btn-speak-full-surah");
  if (btn) btn.firstChild.textContent = window.fullSurahPlayback.paused ? "▶️ " : "⏸️ ";
};

// ⏹️ Arrête complètement la lecture (revient au bouton de départ)
window.stopFullSurah = () => {
  window.fullSurahPlayback.stopped = true;
  window.fullSurahPlayback.paused = false;
  const ctx = window._houroufAudioCtx;
  if (ctx) ctx.resume();
  if (window._currentQuranSource) { try { window._currentQuranSource.stop(); } catch(e) {} }
  stopCurrentQuranAudio();
};

window.speakFullSurah = async () => {
  window.fullSurahPlayback = { paused: false, stopped: false, playing: true };
  renderFullSurahControls(true);

  const rec = quranReciter();
  // Charger + jouer la Bassmala (MP3 dédié si présent, sinon synthèse vocale)
  // Avec un récitateur : sa propre Bassmala (1er verset du Coran), sauf pour Al-Fatiha qui la contient déjà
  const basmalaLoaded = rec === "teacher" ? await loadNormalizedBuffer(`quran/audio/basmala.mp3`) : null;
  if (rec !== "teacher") {
    if (currentSurah.id !== "fatiha") await playUrlAudio(`https://cdn.islamic.network/quran/audio/128/${rec}/1.mp3`);
  } else if (basmalaLoaded) {
    await playLoadedBuffer(basmalaLoaded);
  } else {
    window.speakArabic("بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ");
    await new Promise(r => setTimeout(r, 2000));
  }
  await new Promise(r => setTimeout(r, 500));
  await waitWhilePausedFullSurah();

  const ayahs = currentSurahData.ayahs;
  // 🚀 Précharger le 1er verset pendant que la Bassmala vient de se terminer
  let nextBufferPromise = rec === "teacher" ? loadNormalizedBuffer(`quran/audio/${currentSurah.id}_${ayahs[0].number}.mp3`) : null;

  for (let i = 0; i < ayahs.length; i++) {
    if (window.fullSurahPlayback.stopped) break;
    await waitWhilePausedFullSurah();

    // ✨ Surligner le verset en cours et faire défiler la page vers lui
    document.querySelectorAll(".quran-full-ayah.now-playing").forEach(el => el.classList.remove("now-playing"));
    const ayahEl = document.getElementById(`read-ayah-${i}`);
    if (ayahEl) {
      ayahEl.classList.add("now-playing");
      ayahEl.style.background = "#fff3cd";
      ayahEl.style.borderRadius = "10px";
      ayahEl.style.transition = "background 0.3s";
      ayahEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    if (rec !== "teacher") {
      if (!(await playQuranAyah(ayahs[i].number))) { window.speakArabic(ayahs[i].arabic); await new Promise(r => setTimeout(r, 2000)); }
      if (ayahEl) { ayahEl.classList.remove("now-playing"); ayahEl.style.background = ""; }
      if (window.fullSurahPlayback.stopped) break;
      await new Promise(r => setTimeout(r, 400));
      await waitWhilePausedFullSurah();
      continue;
    }
    const loaded = await nextBufferPromise;
    // 🚀 Lancer dès maintenant le préchargement du verset SUIVANT, pendant que celui-ci joue
    if (i + 1 < ayahs.length) {
      nextBufferPromise = loadNormalizedBuffer(`quran/audio/${currentSurah.id}_${ayahs[i + 1].number}.mp3`);
    }

    if (loaded) {
      await playLoadedBuffer(loaded);
    } else {
      window.speakArabic(ayahs[i].arabic);
      await new Promise(r => setTimeout(r, 2000));
    }

    if (ayahEl) { ayahEl.classList.remove("now-playing"); ayahEl.style.background = ""; }
    if (window.fullSurahPlayback.stopped) break;
    await new Promise(r => setTimeout(r, 500));
    await waitWhilePausedFullSurah();
  }

  window.fullSurahPlayback.playing = false;
  renderFullSurahControls(false);
};

// Affiche soit le bouton "Écouter" de départ, soit les boutons Pause/Arrêt pendant la lecture
function renderFullSurahControls(isPlaying) {
  const container = document.getElementById("full-surah-controls");
  if (!container) return;
  if (isPlaying) {
    container.innerHTML = `
      <button onclick="togglePauseFullSurah()" class="q-btn-listen" id="btn-speak-full-surah" style="margin-top:16px">⏸️ <span id="btn-speak-full-surah-label">${bi("إيقاف مؤقت","pauseReading")}</span></button>
      <button onclick="stopFullSurah()" class="q-btn-repeat" style="margin-top:16px">⏹️ ${bi("إنهاء","stopReading")}</button>
    `;
  } else {
    container.innerHTML = `
      <button onclick="speakFullSurah()" class="q-btn-listen" id="btn-speak-full-surah" style="margin-top:16px">🔊 <span id="btn-speak-full-surah-label">${bi("استمع للسورة كاملة","listenFullSurah")}</span></button>
    `;
  }
}

// ===== MODE MÉMORISATION =====
function renderMemorizeMode(autoPlay = true) {
  const ayah = currentSurahData.ayahs[currentAyahIndex];
  const total = currentSurahData.ayahs.length;
  const memorized = (quranMemorized[currentSurah.id] || []).includes(ayah.number);

  document.getElementById("quran-mode-content").innerHTML = `
    <div class="quran-ayah-card memorize-card">
      <div class="quran-ayah-number">${ayahNo(ayah.number)} — ${biH("احفظ", "qMemorizeWord")}</div>
      <div class="quran-ayah-arabic" style="font-size:1.6em;line-height:2.1">${ayah.arabic}</div>
    </div>
    <div class="quran-listen-controls">
      <button onclick="speakAyah()" class="q-btn-listen">🔊 ${biH("استمع", "qListen")}</button>
      <button onclick="repeatAyah()" class="q-btn-repeat">🔁 ${biH("كرّر", "qRepeat")}</button>
    </div>
    <div class="memorize-action">
      ${memorized
        ? `<div class="memorized-badge">✅ ${biH("حفظتها!", "qMemorizedDone")}</div>`
        : `<button onclick="markAyahMemorized(${ayah.number})" class="q-btn-memorize">✅ ${biH("تمّ الحفظ", "qMarkMemorized")}</button>`
      }
    </div>
    <div class="quran-nav">
      <button onclick="prevAyah()" class="q-nav-btn" ${currentAyahIndex===0?"disabled":""}>→ ${bi("السابقة","prevAyah")}</button>
      <span class="q-nav-counter">${currentAyahIndex+1} / ${total}</span>
      <button onclick="nextAyah()" class="q-nav-btn" ${currentAyahIndex===total-1?"disabled":""}>← ${bi("التالية","nextAyah")}</button>
    </div>
  `;
  // ⚠️ Si on vient de marquer ce verset "mémorisé", l'écran va de toute façon avancer au suivant
  // dans l'instant — relancer sa lecture ici serait immédiatement coupé, donc inutile et gênant.
  if (autoPlay) speakAyah(); else stopCurrentQuranAudio();
}

window.markAyahMemorized = async (ayahNum) => {
  if (!quranMemorized[currentSurah.id]) quranMemorized[currentSurah.id] = [];
  if (!quranMemorized[currentSurah.id].includes(ayahNum)) {
    quranMemorized[currentSurah.id].push(ayahNum);
    await saveQuranProgress();
    updateQuranProgress();
    stopCurrentQuranAudio(); // coupe net toute lecture en cours, sans en relancer une nouvelle ici
    renderMemorizeMode(false); // affiche le badge "mémorisé" SANS relancer l'audio (voir plus haut)
    if (currentAyahIndex < currentSurahData.ayahs.length - 1) {
      setTimeout(() => { currentAyahIndex++; renderMemorizeMode(); }, 800);
    }
  }
};

// ===== MODE QUIZ =====
function renderQuizMode() {
  const ayah = currentSurahData.ayahs[currentAyahIndex];
  const total = currentSurahData.ayahs.length;
  const words = ayah.arabic.split(" ");
  const blankIdx = Math.floor(Math.random() * words.length);
  const correctWord = words[blankIdx];
  const displayed = words.map((w, i) => i === blankIdx ? "______" : w).join(" ");

  // Générer des distracteurs depuis les autres ayahs
  const allWords = currentSurahData.ayahs
    .filter((_, i) => i !== currentAyahIndex)
    .flatMap(a => a.arabic.split(" "))
    .filter(w => w !== correctWord);
  const shuffled = allWords.sort(() => Math.random() - 0.5).slice(0, 3);
  const choices = [correctWord, ...shuffled].sort(() => Math.random() - 0.5);

  document.getElementById("quran-mode-content").innerHTML = `
    <div class="quran-ayah-card quiz-card">
      <div class="quran-ayah-number">${ayahNo(ayah.number)} — ${biH("اختبر حفظك", "qTestYourself")}</div>
      <div class="quran-ayah-arabic quiz-text" dir="rtl">${displayed}</div>
    </div>
    <div class="quiz-choices" dir="rtl">
      ${choices.map(c => `
        <button class="quiz-choice-btn" onclick="checkQuranAnswer(this,'${c}','${correctWord}')">
          ${c}
        </button>`).join("")}
    </div>
    <div id="quiz-result" class="quiz-result hidden"></div>
    <div class="quran-nav" style="margin-top:16px">
      <button onclick="prevAyah()" class="q-nav-btn" ${currentAyahIndex===0?"disabled":""}>→ ${bi("السابقة","prevAyah")}</button>
      <span class="q-nav-counter">${currentAyahIndex+1} / ${total}</span>
      <button onclick="nextAyah()" class="q-nav-btn" ${currentAyahIndex===total-1?"disabled":""}>← ${bi("التالية","nextAyah")}</button>
    </div>
  `;
}

window.checkQuranAnswer = (btn, chosen, correct) => {
  document.querySelectorAll(".quiz-choice-btn").forEach(b => b.disabled = true);
  const result = document.getElementById("quiz-result");
  result.classList.remove("hidden");
  if (chosen === correct) {
    btn.style.background = "#27ae60";
    btn.style.color = "white";
    result.innerHTML = "✅ " + bi("صحيح!", "qCorrect");
    result.style.color = "#27ae60";
    speakAyah();
  } else {
    btn.style.background = "#e74c3c";
    btn.style.color = "white";
    document.querySelectorAll(".quiz-choice-btn").forEach(b => {
      if (b.textContent.trim() === correct) { b.style.background="#27ae60"; b.style.color="white"; }
    });
    result.innerHTML = "❌ " + bi("الجواب الصحيح:", "qRightAnswer") + " " + correct;
    result.style.color = "#e74c3c";
  }
};

// ===== NAVIGATION MODES =====
window.setQuranMode = (mode, btn) => {
  currentQuranMode = mode;
  document.querySelectorAll(".quran-mode-btn").forEach(b => b.classList.remove("active"));
  if (btn) btn.classList.add("active");
  renderCurrentMode();
};

function renderCurrentMode() {
  switch(currentQuranMode) {
    case "listen":   renderListenMode();   break;
    case "read":     renderReadMode();     break;
    case "memorize": renderMemorizeMode(); break;
    case "quiz":     renderQuizMode();     break;
  }
}

// Initialiser le module Coran quand l'onglet est ouvert
// switchTab Coran géré dans le patch unifié ci-dessus

// ============================================================
// ===== FIN MODULE CORAN =====
// ============================================================


// ============================================================
//  ⌛ ABONNEMENT : une session déjà ouverte se ferme aussi quand l'abonnement se termine
//  (avant, seul le moment de la connexion était vérifié : un onglet resté ouvert continuait).
//  Vérification toutes les 10 minutes et à chaque retour sur l'onglet.
// ============================================================
let accessLastCheck = 0;
async function recheckSchoolAccess(force) {
    if (isDemoMode || !currentSchoolId || !["student", "parent", "teacher", "schooladmin"].includes(currentRole)) return;
    if (!force && Date.now() - accessLastCheck < 10 * 60000) return;
    accessLastCheck = Date.now();
    try {
        const school = (await getDoc(doc(db, "ecoles", currentSchoolId))).data();
        const err = school ? checkSchoolAccessValid(school) : "⛔ Compte introuvable";
        if (err) { alert(err); window.logout(); }
    } catch (e) { /* pas de réseau : on réessaiera plus tard */ }
}
setInterval(() => recheckSchoolAccess(false), 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) recheckSchoolAccess(true); });

// ============================================================
//  🐾 CHOIX DU COMPAGNON
// ============================================================
Object.assign(DYNAMIC_I18N, {
    petChoose:  { fr:"Choisis ton compagnon", nl:"Kies je maatje", en:"Choose your buddy", es:"Elige tu compañero" },
    petSub:     { fr:"Il grandit à chaque niveau. Tu peux changer quand tu veux, tes étoiles restent.", nl:"Het groeit bij elk niveau. Je mag altijd wisselen, je sterren blijven.", en:"It grows at every level. You can change anytime, your stars stay.", es:"Crece en cada nivel. Puedes cambiar cuando quieras, tus estrellas se quedan." },
    petHello:   { fr:"Ton nouveau compagnon !", nl:"Je nieuwe maatje!", en:"Your new buddy!", es:"¡Tu nuevo compañero!" },
    gamesTitle: { fr:"Jeux", nl:"Spelletjes", en:"Games", es:"Juegos" },
    gamesSub:   { fr:"Joue, apprends et gagne des étoiles ⭐", nl:"Speel, leer en verdien sterren ⭐", en:"Play, learn and earn stars ⭐", es:"Juega, aprende y gana estrellas ⭐" },
    gBalloons:  { fr:"Les ballons des lettres", nl:"De letterballonnen", en:"Letter balloons", es:"Los globos de letras" },
    gBalloonsS: { fr:"Écoute la lettre et éclate le bon ballon !", nl:"Luister naar de letter en laat de juiste ballon knallen!", en:"Listen to the letter and pop the right balloon!", es:"¡Escucha la letra y explota el globo correcto!" },
    gMemory:    { fr:"Le memory", nl:"Memory", en:"Memory", es:"Memoria" },
    gMemoryS:   { fr:"Retrouve chaque lettre et son image", nl:"Zoek elke letter en haar afbeelding", en:"Match each letter with its picture", es:"Encuentra cada letra y su imagen" },
    gEasy:      { fr:"Facile", nl:"Makkelijk", en:"Easy", es:"Fácil" },
    gHard:      { fr:"Difficile", nl:"Moeilijk", en:"Hard", es:"Difícil" },
    gListenAgain:{ fr:"Réécouter", nl:"Opnieuw luisteren", en:"Listen again", es:"Escuchar otra vez" },
    gMoves:     { fr:"coups", nl:"zetten", en:"moves", es:"jugadas" },
    gPlayAgain: { fr:"Rejouer", nl:"Opnieuw spelen", en:"Play again", es:"Jugar otra vez" },
    gBackGames: { fr:"Autres jeux", nl:"Andere spelletjes", en:"Other games", es:"Otros juegos" },
    gWellDone:  { fr:"Bravo !", nl:"Goed zo!", en:"Well done!", es:"¡Bravo!" },
    gFound:     { fr:"bonnes réponses", nl:"goede antwoorden", en:"right answers", es:"respuestas correctas" },
    gCapReached:{ fr:"Tu as gagné toutes les étoiles des jeux pour aujourd'hui. Continue avec les leçons !", nl:"Je hebt vandaag alle spelsterren verdiend. Ga verder met de lessen!", en:"You've earned all today's game stars. Keep going with the lessons!", es:"Has ganado todas las estrellas de juegos de hoy. ¡Sigue con las lecciones!" },
});
window.openPetGrid = () => {
    if (!_game) return;
    const g = _game, lv = gameLevel(g.xp), cur = g.pet || "bird";
    gameOpenSheet(`<h2>🐾 ${biH("اختر رفيقك", "petChoose")}</h2>
        <p class="gb-sheet-sub">${biH("يكبر مع كلّ مستوى. يمكنك التغيير متى شئت، ونجومك تبقى", "petSub")}</p>
        <div class="pet-grid">${Object.entries(GAME_PETS).map(([k, p]) => `
            <button class="pet-card ${k === cur ? "on" : ""}" onclick="choosePet('${k}')">
                <span class="pet-big">${p.s[lv - 1]}</span>
                <span class="pet-name">${gTr(p.ar, p.tr)}</span>
                <span class="pet-evo">${p.s.filter((x, i) => i % 3 === 0 || i === 9).join(" ")}</span>
            </button>`).join("")}</div>`);
};
window.choosePet = (k) => {
    if (!_game || !GAME_PETS[k]) return;
    _game.pet = k; _game.champ = "pet"; gameSave(); renderGameBar();
    document.querySelectorAll(".gb-modal-bg").forEach(m => m.remove());
    gameSound("win");
    setTimeout(() => gameSay(`${gameMascotAt(gameLevel(_game.xp) - 1)} ${biH("رفيقك الجديد!", "petHello")}`), 150);
};

// ============================================================
//  🎮 MINI-JEUX : ballons des lettres et memory
//  Lettres utilisées : celles que l'élève a déjà apprises (au moins 6), sinon les 10 premières.
// ============================================================
let gamesStudentLearned = [];
async function gamesPool() {
    try { const d = await getStudentData(currentUser); gamesStudentLearned = d.learned || []; } catch (e) {}
    const pool = gamesStudentLearned.length >= 6 ? [...gamesStudentLearned] : [...Array(10).keys()];
    return pool.filter(i => lettres[i]);
}
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function gamesLetterSound(i) {
    const it = lettres[i]; if (!it) return;
    window.playNormalizedAudio(it.son).then(ok => { if (!ok) trySpeechSynthesis(it.l); });
}
function gamesBlip(kind) {
    try {
        const ctx = getAudioCtx(), t = ctx.currentTime, out = audioOut(ctx);
        if (kind === "pop") {
            const len = Math.floor(ctx.sampleRate * .12), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
            for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
            const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
            s.buffer = buf; f.type = "bandpass"; f.frequency.value = 1800; g.gain.value = .9; s.connect(f); f.connect(g); g.connect(out); s.start(t);
        }
        const notes = kind === "pop" ? [880, 1320] : kind === "flip" ? [660] : kind === "match" ? [784, 1047] : [220, 180];
        notes.forEach((fq, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = kind === "bad" ? "square" : "triangle"; o.frequency.value = fq;
            g.gain.setValueAtTime(.0001, t + i * .08); g.gain.exponentialRampToValueAtTime(kind === "bad" ? .05 : .15, t + i * .08 + .01); g.gain.exponentialRampToValueAtTime(.0001, t + i * .08 + .2);
            o.connect(g); g.connect(out); o.start(t + i * .08); o.stop(t + i * .08 + .25); });
    } catch (e) {}
}
function gamesHome() {
    gamesStop();
    const el = document.getElementById("games-root"); if (!el) return;
    el.innerHTML = `
        <div class="games-head"><h2>🎮 ${biH("ألعاب", "gamesTitle")}</h2><p>${biH("العب وتعلّم واربح النجوم ⭐", "gamesSub")}</p></div>
        <div class="games-list">
            <div class="game-card gc-balloons">
                <div class="gc-art">🎈<span>ب</span>🎈</div>
                <h3>${biH("بالونات الحروف", "gBalloons")}</h3>
                <p>${biH("استمع إلى الحرف وفجّر البالون الصحيح!", "gBalloonsS")}</p>
                <button class="gc-play" onclick="balloonsStart()">▶</button>
            </div>
            <div class="game-card gc-memory">
                <div class="gc-art">🃏<span>ت</span>🍎</div>
                <h3>${biH("لعبة الذاكرة", "gMemory")}</h3>
                <p>${biH("جد كلّ حرف وصورته", "gMemoryS")}</p>
                <div class="gc-levels">
                    <button class="gc-play" onclick="memoryStart(4)">😊 ${biH("سهل", "gEasy")}</button>
                    <button class="gc-play gc-hard" onclick="memoryStart(6)">🔥 ${biH("صعب", "gHard")}</button>
                </div>
            </div>
        </div>`;
}
window.gamesHome = gamesHome;
function gamesStop() {
    if (BAL.raf) cancelAnimationFrame(BAL.raf);
    BAL.raf = null; BAL.running = false;
    clearTimeout(MEM.t);
}
function gamesEnd(score, total, bonus, extra) {
    const capped = (_game?.dayGame || 0) >= GAME_GAMES_CAP;
    gameEvent("gameDone", { bonus });
    const el = document.getElementById("games-root");
    const pct = total ? score / total : 1;
    el.innerHTML = `<div class="games-end">
        <div class="ge-emoji">${pct >= .9 ? "🏆" : pct >= .6 ? "🌟" : "💪"}</div>
        <h2>${biH("أحسنت!", "gWellDone")}</h2>
        <p class="ge-score">${extra}</p>
        ${_game ? `<p class="ge-pet">${champMode() === "pet" ? gameMascotAt(gameLevel(_game.xp) - 1) : champEmoji(_game)}</p>` : ""}
        ${capped ? `<p class="ge-cap">${biH("ربحت كلّ نجوم الألعاب لهذا اليوم. واصل مع الدروس!", "gCapReached")}</p>` : ""}
        <div class="ge-btns">
            <button class="btn-primary" onclick="${BAL.last ? "balloonsStart()" : `memoryStart(${MEM.pairs})`}">🔄 ${biH("العب مرة أخرى", "gPlayAgain")}</button>
            <button class="btn-secondary" onclick="gamesHome()">🎮 ${biH("ألعاب أخرى", "gBackGames")}</button>
        </div></div>`;
    if (pct >= .9) gameConfetti();
}

// ---------- 🎈 Ballons ----------
const BAL = { raf: null, running: false, pool: [], round: 0, total: 10, score: 0, target: -1, items: [], last: false, lock: false };
const BAL_COLORS = ["#FF6B6B", "#4ECDC4", "#FFB830", "#8E7CF2", "#6BCB77", "#FF8FB1"];
window.balloonsStart = async () => {
    gamesStop(); BAL.last = true; MEM.last = false;
    BAL.pool = await gamesPool(); BAL.round = 0; BAL.score = 0;
    const el = document.getElementById("games-root");
    el.innerHTML = `<div class="bal-top">
            <button class="bal-back" onclick="gamesHome()">✕</button>
            <span class="bal-count" id="bal-count" dir="ltr">1 / ${BAL.total}</span>
            <span class="bal-score" id="bal-score">⭐ 0</span>
        </div>
        <button class="bal-listen" onclick="balloonsReplay()">🔊 ${biH("أعد الاستماع", "gListenAgain")}</button>
        <div class="bal-arena" id="bal-arena"></div>`;
    BAL.running = true; balloonsRound();
    let last = performance.now();
    const loop = (ts) => {
        if (!BAL.running) return;
        const dt = Math.min(.05, (ts - last) / 1000); last = ts;
        const arena = document.getElementById("bal-arena"); if (!arena) { BAL.running = false; return; }
        const H = arena.clientHeight;
        BAL.items.forEach(b => {
            if (b.popped) return;
            b.y -= b.v * dt; b.t += dt;
            if (b.y < -130) { b.y = H + 20 + Math.random() * 80; b.x = 6 + Math.random() * 74; }
            b.el.style.left = b.x + "%"; b.el.style.top = b.y + "px";
            b.el.style.marginLeft = (Math.sin(b.t * 1.6 + b.ph) * 10) + "px";
        });
        BAL.raf = requestAnimationFrame(loop);
    };
    BAL.raf = requestAnimationFrame(loop);
};
function balloonsRound() {
    if (BAL.round >= BAL.total) { BAL.running = false; gamesEnd(BAL.score, BAL.total, BAL.score === BAL.total ? 10 : 0, `🎈 ${BAL.score} / ${BAL.total} ${biH("إجابات صحيحة", "gFound")}`); return; }
    BAL.lock = false;
    const arena = document.getElementById("bal-arena"); if (!arena) return;
    document.getElementById("bal-count").textContent = `${BAL.round + 1} / ${BAL.total}`;
    const target = BAL.pool[Math.floor(Math.random() * BAL.pool.length)];
    BAL.target = target;
    const n = Math.min(5, 3 + Math.floor(BAL.round / 3));            // de 3 à 5 ballons
    const others = shuffle(lettres.map((_, i) => i).filter(i => i !== target)).slice(0, n - 1);
    const letters = shuffle([target, ...others]);
    arena.innerHTML = ""; BAL.items = [];
    const H = arena.clientHeight || 420, speed = 55 + BAL.round * 7;
    letters.forEach((li, k) => {
        const el = document.createElement("button");
        el.className = "balloon";
        el.style.setProperty("--c", BAL_COLORS[(k + BAL.round) % BAL_COLORS.length]);
        el.innerHTML = `<span class="bl-l">${lettres[li].l}</span><i></i>`;
        const b = { el, li, x: 4 + (k * (80 / letters.length)) + Math.random() * 6, y: H + 20 + k * 70 + Math.random() * 40, v: speed * (.85 + Math.random() * .3), t: 0, ph: Math.random() * 6, popped: false };
        el.onclick = () => balloonsTap(b);
        arena.appendChild(el); BAL.items.push(b);
    });
    setTimeout(() => gamesLetterSound(target), 350);
}
window.balloonsReplay = () => gamesLetterSound(BAL.target);
window._balTarget = () => lettres[BAL.target]?.l; // (utile pour les tests automatiques)
function balloonsTap(b) {
    if (b.popped || BAL.lock) return;
    if (b.li === BAL.target) {
        BAL.lock = true; b.popped = true; b.el.classList.add("pop");
        gamesBlip("pop"); BAL.score++; BAL.round++;
        document.getElementById("bal-score").textContent = "⭐ " + BAL.score;
        gameEvent("gameRight");
        setTimeout(() => { if (BAL.running) balloonsRound(); }, 750);
    } else {
        gamesBlip("bad"); b.el.classList.remove("wobble"); void b.el.offsetWidth; b.el.classList.add("wobble");
        setTimeout(() => gamesLetterSound(BAL.target), 300);
    }
}

// ---------- 🃏 Memory ----------
const MEM = { pairs: 4, cards: [], open: [], found: 0, moves: 0, t: null, last: false };
window.memoryStart = async (pairs) => {
    gamesStop(); MEM.last = true; BAL.last = false;
    const pool = (await gamesPool()).filter(i => lettres[i].img);
    const pick = shuffle(pool.length >= pairs ? pool : lettres.map((_, i) => i)).slice(0, pairs);
    MEM.pairs = pairs; MEM.found = 0; MEM.moves = 0; MEM.open = [];
    MEM.cards = shuffle(pick.flatMap(i => [{ i, kind: "l" }, { i, kind: "p" }]));
    const el = document.getElementById("games-root");
    el.innerHTML = `<div class="bal-top">
            <button class="bal-back" onclick="gamesHome()">✕</button>
            <span class="bal-count" id="mem-found" dir="ltr">0 / ${pairs}</span>
            <span class="bal-score" id="mem-moves">0 ${biH("محاولات", "gMoves")}</span>
        </div>
        <div class="mem-grid ${pairs > 4 ? "mem-6" : ""}">${MEM.cards.map((c, k) => `
            <button class="mem-card" id="mem-${k}" onclick="memoryFlip(${k})">
                <span class="mem-in">
                    <span class="mem-back">؟</span>
                    <span class="mem-face">${c.kind === "l" ? `<b>${lettres[c.i].l}</b>` : `<img src="${lettres[c.i].img}" alt="" onerror="this.remove()"><small>${lettres[c.i].mot}</small>`}</span>
                </span>
            </button>`).join("")}</div>`;
};
window.memoryFlip = (k) => {
    const c = MEM.cards[k], el = document.getElementById("mem-" + k);
    if (!c || c.done || MEM.open.includes(k) || MEM.open.length >= 2) return;
    el.classList.add("flip"); gamesBlip("flip"); MEM.open.push(k);
    if (c.kind === "l") gamesLetterSound(c.i);
    if (MEM.open.length < 2) return;
    MEM.moves++;
    document.getElementById("mem-moves").textContent = `${MEM.moves} ${bi("محاولات", "gMoves")}`;
    const [a, b] = MEM.open.map(x => MEM.cards[x]);
    if (a.i === b.i && a.kind !== b.kind) {
        a.done = b.done = true; MEM.found++;
        MEM.open.forEach(x => document.getElementById("mem-" + x).classList.add("ok"));
        MEM.open = []; gamesBlip("match");
        setTimeout(() => gamesLetterSound(a.i), 250);
        document.getElementById("mem-found").textContent = `${MEM.found} / ${MEM.pairs}`;
        if (MEM.found === MEM.pairs) {
            const great = MEM.moves <= MEM.pairs + 2;
            MEM.t = setTimeout(() => gamesEnd(MEM.pairs, MEM.pairs, great ? 10 : 0, `🃏 ${MEM.pairs} / ${MEM.pairs} · ${MEM.moves} ${biH("محاولات", "gMoves")}`), 900);
        }
    } else {
        MEM.t = setTimeout(() => { MEM.open.forEach(x => document.getElementById("mem-" + x)?.classList.remove("flip")); MEM.open = []; }, 1000);
    }
};


// ============================================================
//  🖼️ MA PHOTO : l'élève choisit sa photo ou une image, qui l'accompagne pendant l'apprentissage
//  - Version famille (et démo) : photo de l'appareil OU image au choix
//  - Version école : image au choix seulement (pas de photo d'enfant envoyée dans le cloud de l'école)
//  Affichage : médaillon fleuri en bas à droite (il applaudit à chaque ⭐), accueil en grand,
//  et dans chaque fête (niveau, badge, objectif du jour).
// ============================================================
let _kidPic = "";
const KID_AVATARS = [
    ["🦁", "#FFD36E", "#FF8C42"], ["🐱", "#FFC1D9", "#FF6FA5"], ["🐼", "#D9F2E6", "#5FBF8F"], ["🦊", "#FFD8B0", "#F2763C"],
    ["🐰", "#E9E2FF", "#9B87F5"], ["🐸", "#D6F5C9", "#4CAF50"], ["🦄", "#FFE0F7", "#C77DFF"], ["🐢", "#CFF3EC", "#2BB3A0"],
    ["🐬", "#CDEBFF", "#3A8DDE"], ["🦋", "#E3E8FF", "#5C6BC0"], ["🚀", "#DCE3FF", "#3D348B"], ["⚽", "#E8F5E9", "#43A047"],
    ["🌸", "#FFE4EC", "#EC407A"], ["🌙", "#FFF2C7", "#3D348B"], ["⭐", "#FFF6CC", "#F5A623"], ["🌈", "#E0F7FA", "#7E57C2"],
];
const _kidAvCache = {};
function kidAvatarUrl(i) {
    const a = KID_AVATARS[i]; if (!a) return "";
    if (_kidAvCache[i]) return _kidAvCache[i];
    const c = document.createElement("canvas"); c.width = c.height = 240;
    const x = c.getContext("2d"), g = x.createRadialGradient(100, 90, 20, 120, 120, 150);
    g.addColorStop(0, a[1]); g.addColorStop(1, a[2]);
    x.fillStyle = g; x.fillRect(0, 0, 240, 240);
    x.font = "150px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";
    x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(a[0], 120, 132);
    return (_kidAvCache[i] = c.toDataURL("image/png"));
}
function kidPicUrl(data) {
    if (data?.photo) return data.photo;
    if (Number.isInteger(data?.avatar) && KID_AVATARS[data.avatar]) return kidAvatarUrl(data.avatar);
    return "";
}
const kidCanUsePhoto = () => isDemoMode || currentOrgType === "family";

// Le médaillon qui accompagne l'élève (dans l'écran élève uniquement)
function renderKidBuddy() {
    const screen = document.getElementById("screen-menu");
    if (!screen || currentRole !== "student") return;
    let b = document.getElementById("kid-buddy");
    if (!b) { b = document.createElement("button"); b.id = "kid-buddy"; b.onclick = () => window.openKidPicPicker(); screen.appendChild(b); }
    b.className = "kid-buddy" + (_kidPic ? "" : " kid-buddy-empty");
    b.title = bi("صورتي", "kidPicTitle");
    b.innerHTML = _kidPic ? `<img src="${_kidPic}" alt="">` : `<span>🖼️</span><small>صورتي</small>`;
}
function kidBuddyCheer() {
    const b = document.getElementById("kid-buddy"); if (!b || !_kidPic) return;
    b.classList.remove("kb-cheer"); void b.offsetWidth; b.classList.add("kb-cheer");
    const p = document.createElement("span");
    p.className = "kb-pop"; p.textContent = ["👏", "⭐", "💪", "🎉", "❤️"][Math.floor(Math.random() * 5)];
    b.appendChild(p); setTimeout(() => p.remove(), 1100);
}

window.openKidPicPicker = () => {
    document.querySelectorAll(".gb-modal-bg").forEach(m => m.remove());
    gameOpenSheet(`<h2>🖼️ ${biH("صورتي", "kidPicTitle")}</h2>
        <p class="gb-sheet-sub">${biH("ترافقك خلال تعلّمك وتصفّق لك مع كلّ نجمة", "kidPicSub")}</p>
        <div class="kid-pic-now">${_kidPic ? logoWreathHtml(_kidPic, "small") : `<div class="p-photo-empty">👦👧</div>`}</div>
        ${kidCanUsePhoto() ? `<label class="btn-admin-add kid-pic-btn">📷 ${biH("صورة من جهازي", "kidPicDevice")}
            <input type="file" accept="image/*" onchange="kidPickPhoto(this)" hidden></label>
            <p class="gb-sheet-sub" style="margin-top:12px">${biH("أو اختر صورة", "kidPicOr")}</p>` : ""}
        <div class="kid-av-grid">${KID_AVATARS.map((a, i) => `<button class="kid-av" onclick="kidChooseAvatar(${i})"><img src="${kidAvatarUrl(i)}" alt="${a[0]}"></button>`).join("")}</div>
        ${_kidPic ? `<button class="btn-delete kid-pic-remove" onclick="kidRemovePic()">🗑️ ${biH("إزالة الصورة", "pPhotoRemove")}</button>` : ""}`);
};
async function kidSavePic(fields) {
    if (isDemoMode) { window._demoStudent = Object.assign(window._demoStudent || { learned: [], quizScores: [] }, fields); Object.keys(fields).forEach(k => { if (fields[k] === null) delete window._demoStudent[k]; }); return; }
    const f = {}; Object.entries(fields).forEach(([k, v]) => f[k] = v === null ? deleteField() : v);
    await setDoc(doc(db, "eleves", currentUser), f, { merge: true });
}
function kidPicDone(url) {
    _kidPic = url;
    document.querySelectorAll(".gb-modal-bg").forEach(m => m.remove());
    renderKidBuddy();
    if (currentOrgType === "family") {
        const img = document.getElementById("header-logo-img"), emoji = document.getElementById("header-logo-emoji");
        if (img && url) { img.src = url; img.classList.remove("hidden"); img.classList.add("child-photo-header"); emoji?.classList.add("hidden"); }
    }
    if (url) { gameSound("win"); gameConfetti(); setTimeout(kidBuddyCheer, 300); }
}
window.kidPickPhoto = async (input) => {
    const file = input.files?.[0]; if (!file || !kidCanUsePhoto()) return;
    try {
        const url = await resizePhotoToDataUrl(file);
        await kidSavePic({ photo: url, avatar: null });
        kidPicDone(url);
    } catch (e) { alert("❌ " + e.message); }
};
window.kidChooseAvatar = async (i) => {
    try { await kidSavePic({ avatar: i, photo: null }); kidPicDone(kidAvatarUrl(i)); }
    catch (e) { alert("❌ " + e.message); }
};
window.kidRemovePic = async () => {
    try { await kidSavePic({ avatar: null, photo: null }); kidPicDone(""); }
    catch (e) { alert("❌ " + e.message); }
};
Object.assign(DYNAMIC_I18N, {
    kidPicTitle:  { fr: "Ma photo", nl: "Mijn foto", en: "My picture", es: "Mi foto" },
    kidPicSub:    { fr: "Elle t'accompagne pendant que tu apprends et t'applaudit à chaque étoile", nl: "Ze vergezelt je tijdens het leren en applaudisseert bij elke ster", en: "It stays with you while you learn and cheers at every star", es: "Te acompaña mientras aprendes y te aplaude en cada estrella" },
    kidPicDevice: { fr: "Une photo de mon appareil", nl: "Een foto van mijn toestel", en: "A photo from my device", es: "Una foto de mi dispositivo" },
    kidPicOr:     { fr: "ou choisis une image", nl: "of kies een afbeelding", en: "or pick a picture", es: "o elige una imagen" },
});


// ============================================================
//  🏆 MON CHAMPION : l'élève choisit son univers
//  🏋️ l'haltérophile (le poids monte avec les étoiles) · 🤺 le duel d'escrime (5 ⭐ = 1 touche)
//  · 🥚 le compagnon (l'univers d'origine). Les étoiles restent la seule monnaie : rien ne change
//  dans la façon de les gagner, ni dans les plafonds quotidiens.
// ============================================================
const CHAMP_MEDALS = [[50, "🥉"], [100, "🥈"], [150, "🥇"], [200, "🏆"], [250, "👑"]];
const CHAMP_MINI = [30, 40];                                              // petites fêtes avant la 1re médaille
const champKg = xp => 20 + 2.5 * Math.floor((xp || 0) / 20);           // +2,5 kg toutes les 20 ⭐
const champKgTxt = kg => String(kg).replace(".", ",");
const champXpFor = kg => (kg - 20) / 2.5 * 20;
const CHAMP_TOUCH_XP = 5;                                                 // 5 ⭐ = 1 touche
function champDuel(xp) {
    let t = Math.floor((xp || 0) / CHAMP_TOUCH_XP), n = 1;
    for (;;) { const need = Math.min(10 + 2 * (n - 1), 20); if (t < need) return { opp: n, need, hit: t, wins: n - 1 }; t -= need; n++; }
}
const DUEL_COLORS = ["#7B1FA2", "#E53935", "#1E88E5", "#2E7D32", "#F57C00", "#00838F", "#5D4037", "#C2185B"];
const champMode = (g = _game) => (g?.champ === "lift" || g?.champ === "duel") ? g.champ : "pet";
const champEmoji = (g = _game) => champMode(g) === "lift" ? "🏋️" : champMode(g) === "duel" ? "🤺" : gameMascotAt(gameLevel(g?.xp || 0) - 1, g);
let _champAnim = false;
// Texte arabe avec un nombre + sa traduction, chaque partie isolée (pas de mélange de sens d'écriture)
function champN(ar, key, n) {
    const tr = currentUILang && DYNAMIC_I18N[key]?.[currentUILang];
    return `<bdi dir="rtl">${ar.replace("{n}", n)}</bdi>${tr ? ` · <bdi dir="ltr">${tr.replace("{n}", n)}</bdi>` : ""}`;
}

function champAfterXp(xpBefore, xpAfter) {
    const m = champMode(); if (m === "pet") return;
    _champAnim = true;
    if (m === "lift") {
        const a = champKg(xpBefore), b = champKg(xpAfter);
        CHAMP_MEDALS.forEach(([kg, e]) => { if (a < kg && b >= kg) gameCelebrate(e, `${kg} kg !`, bi("رفعت وزنًا جديدًا! أنت بطل", "champMedal")); });
        CHAMP_MINI.forEach(kg => { if (a < kg && b >= kg) gameCelebrate("💪", `${kg} kg !`, bi("أحسنت! أنت تصبح أقوى", "champMini")); });
    } else {
        const a = champDuel(xpBefore), b = champDuel(xpAfter);
        if (b.wins > a.wins) gameCelebrate("🤺", bi("فزت في المبارزة!", "champDuelWon"), `${bi("الخصم", "champOpp")} ${b.wins} 🙇 · ${bi("خصم جديد أقوى ينتظرك", "champNextOpp")}`);
    }
}

// --- Dessins ---
function liftSvg(kg, anim) {
    const n = Math.min(5, 1 + Math.floor((kg - 20) / 40)), cols = ["#E53935", "#1E88E5", "#43A047", "#F5A623", "#7B1FA2"];
    let plates = "";
    for (let i = 0; i < n; i++) {
        const h = 60 - i * 8, w = 15 - i, xl = 92 + i * 17, xr = 308 - i * 17 - w;
        plates += `<rect x="${xl}" y="${64 - h / 2}" width="${w}" height="${h}" rx="4" fill="${cols[i]}"/><rect x="${xr}" y="${64 - h / 2}" width="${w}" height="${h}" rx="4" fill="${cols[i]}"/>`;
    }
    const up = anim ? `<animateTransform attributeName="transform" type="translate" values="0 52;0 52;0 0" keyTimes="0;.35;1" dur=".9s" fill="freeze"/>` : "";
    const arm = (x2) => `<line x1="${x2 < 200 ? 182 : 218}" y1="112" x2="${x2}" y2="68" stroke="#E8B48A" stroke-width="13" stroke-linecap="round">${anim ? `<animate attributeName="y2" values="120;120;68" keyTimes="0;.35;1" dur=".9s" fill="freeze"/>` : ""}</line>`;
    return `<svg viewBox="0 0 400 250" class="champ-svg" aria-hidden="true">
        <rect x="0" y="222" width="400" height="28" rx="6" fill="#C9A27E"/><rect x="110" y="214" width="180" height="10" rx="4" fill="#8B5E3C"/>
        <path d="M180 212 L188 165 M220 212 L212 165" stroke="#3D348B" stroke-width="16" stroke-linecap="round"/>
        <rect x="176" y="100" width="48" height="72" rx="20" fill="#F5A623"/>
        <text x="200" y="145" text-anchor="middle" font-size="22" font-weight="800" fill="#fff">ح</text>
        ${arm(150)}${arm(250)}
        <circle cx="200" cy="80" r="22" fill="#E8B48A"/><circle cx="192" cy="78" r="3" fill="#2B2560"/><circle cx="208" cy="78" r="3" fill="#2B2560"/>
        <path d="M190 89 Q200 97 210 89" stroke="#2B2560" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M178 70 Q200 48 222 70" fill="#3D348B"/>
        <g>${up}<rect x="70" y="60" width="260" height="8" rx="4" fill="#666"/>${plates}</g>
        ${anim ? `<text x="200" y="30" text-anchor="middle" font-size="28" opacity="0">✨<animate attributeName="opacity" values="0;0;1;0" keyTimes="0;.6;.8;1" dur="1.6s" fill="freeze"/></text><text x="340" y="135" font-size="34" opacity="0">💪<animate attributeName="opacity" values="0;0;1;1;0" keyTimes="0;.6;.75;.9;1" dur="1.8s" fill="freeze"/></text>` : ""}
    </svg>`;
}
function duelSvg(d, anim) {
    const c = DUEL_COLORS[(d.opp - 1) % DUEL_COLORS.length];
    const lunge = anim ? `<animateTransform attributeName="transform" type="translate" values="-34 0;-34 0;8 0;0 0" keyTimes="0;.3;.55;1" dur=".9s" fill="freeze"/>` : "";
    return `<svg viewBox="0 0 400 250" class="champ-svg" aria-hidden="true">
        <rect x="0" y="222" width="400" height="28" rx="6" fill="#B9C3D6"/><rect x="20" y="214" width="360" height="8" rx="3" fill="#7E8AA3"/>
        <g>${lunge}
            <path d="M95 212 L112 168 M140 212 L128 168" stroke="#3D348B" stroke-width="14" stroke-linecap="round"/>
            <rect x="102" y="110" width="40" height="64" rx="16" fill="#fff" stroke="#3D348B" stroke-width="3"/>
            <text x="122" y="150" text-anchor="middle" font-size="20" font-weight="800" fill="#F5A623">ح</text>
            <circle cx="124" cy="92" r="19" fill="#4D4D66"/><path d="M110 86 h28 M110 93 h28 M110 100 h26" stroke="#9aa" stroke-width="2"/>
            <path d="M140 124 L190 120" stroke="#3D348B" stroke-width="10" stroke-linecap="round"/><path d="M190 120 L262 112" stroke="#C0C0C0" stroke-width="4" stroke-linecap="round"/>
            <path d="M104 124 L82 100" stroke="#3D348B" stroke-width="10" stroke-linecap="round"/>
        </g>
        <g>
            <path d="M300 212 L290 168 M325 212 L318 168" stroke="${c}" stroke-width="14" stroke-linecap="round"/>
            <rect x="284" y="110" width="40" height="64" rx="16" fill="#fff" stroke="${c}" stroke-width="3"/>
            <circle cx="302" cy="92" r="19" fill="#4D4D66"/><path d="M288 86 h28 M288 93 h28 M290 100 h26" stroke="#9aa" stroke-width="2"/>
            <path d="M286 130 L250 150 L222 170" stroke="#C0C0C0" stroke-width="4" stroke-linecap="round" fill="none"/>
            <text x="304" y="158" text-anchor="middle" font-size="18" font-weight="800" fill="${c}">${d.opp}</text>
        </g>
        ${anim ? `<text x="250" y="104" font-size="32" opacity="0">💥<animate attributeName="opacity" values="0;0;1;0" keyTimes="0;.45;.6;1" dur="1.4s" fill="freeze"/></text>` : ""}
    </svg>`;
}

function champBarHtml() {
    const g = _game, m = champMode(), anim = _champAnim, lv = gameLevel(g.xp);
    _champAnim = false;
    let scene, head, pct, sub, steps = "", extra;
    if (m === "lift") {
        const kg = champKg(g.xp), next = CHAMP_MEDALS.find(([k]) => k > kg), prev = [...CHAMP_MEDALS].reverse().find(([k]) => k <= kg);
        const lo = prev ? prev[0] : 20;
        pct = next ? Math.round((kg - lo) / (next[0] - lo) * 100) : 100;
        scene = liftSvg(kg, anim);
        head = `<span class="gb-kg" dir="ltr">${champKgTxt(kg)} kg</span> <span class="gb-ok">✓ ${champN("نجح!", "champOk", "")}</span>`;
        sub = next ? `${next[1]} ${next[0]} kg : ⭐ ${champXpFor(next[0]) - g.xp}` : `👑 ${bi("أسطورة!", "champLegend")}`;
        steps = `<div class="gb-steps">${CHAMP_MEDALS.slice(0, 4).map(([k, e]) => `<span class="${kg >= k ? "on" : ""}">${e} ${k}</span>`).join("")}</div>`;
        extra = `🏋️ ${champKgTxt(kg)} kg`;
    } else {
        const d = champDuel(g.xp), left = d.need - d.hit, col = DUEL_COLORS[(d.opp - 1) % DUEL_COLORS.length];
        pct = Math.round(left / d.need * 100);
        scene = duelSvg(d, anim);
        head = `<span>🧒 <bdi>${bi("أنت", "champYou")}</bdi></span> <span class="gb-vs">⚔️</span> <span style="color:${col}">${champN("الخصم {n}", "champOppN", d.opp)}</span>`;
        sub = champN("بقيت {n} لمسات للفوز", "champLeftN", left);
        extra = `⚔️ ${d.wins}`;
    }
    return `<div class="game-bar gb-champ gb-champ-${m}">
        <button class="gb-scene" onclick="gameMascotTalk()" title="${bi("المستوى", "gLevel")} ${lv} · ${gameTitle(lv)}">${scene}<span id="gb-mascot-emoji"></span></button>
        <div class="gb-main">
            <div class="gb-champ-head">${head}</div>
            <div class="gb-bar ${m === "duel" ? "gb-bar-duel" : ""}"><span style="width:${pct}%"></span></div>
            ${steps}
            <div class="gb-champ-sub">${sub}</div>
            <div class="gb-pills">
                <button class="gb-chip" onclick="openGameHowTo()">⭐ ${g.xp}</button>
                <button class="gb-chip ${g.lastGoalDay === todayLocalIso() ? "gb-fire-on" : ""}" onclick="openGameHowTo()" title="${bi("أيام متتالية", "gStreak")}">🔥 ${g.streak}</button>
                <button class="gb-chip" onclick="openGameBadges()" title="${bi("أوسمتي", "gBadges")}">🏅 ${g.badges.length}</button>
                <span class="gb-chip gb-chip-info">${extra}</span>
                <button class="gb-chip gb-pet" onclick="openPetPicker()" title="${bi("اختر بطلك", "champChoose")}">🏆</button>
                <button class="gb-chip gb-tour" onclick="openTourMenu()" title="${bi("كيف تعمل؟", "tourHelp")}">🎬</button>
            </div>
        </div>
        <div id="gb-bubble" class="gb-bubble hidden"></div>
    </div>`;
}

window.openPetPicker = () => {
    if (!_game) return;
    const cur = champMode(), lv = gameLevel(_game.xp);
    const card = (k, ic, bg, ar, key, subAr, subKey) => `
        <button class="champ-card ${cur === k ? "on" : ""}" onclick="chooseChamp('${k}')">
            <span class="champ-ic" style="background:${bg}">${ic}</span>
            <span class="champ-txt"><b>${biH(ar, key)}</b><small>${biH(subAr, subKey)}</small></span>
        </button>`;
    gameOpenSheet(`<h2>🏆 ${biH("اختر بطلك", "champChoose")}</h2>
        <p class="gb-sheet-sub">${biH("نجومك تبقى، ويمكنك التغيير متى شئت", "champSub")}</p>
        <div class="champ-pick">
            ${card("lift", "🏋️", "#FFD36E", "الرافع", "champLift", "الوزن يرتفع كلّما تعلّمت", "champLiftSub")}
            ${card("duel", "🤺", "#CDEBFF", "المبارزة", "champDuel", "كلّ إجابة صحيحة = لمسة", "champDuelSub")}
            ${card("pet", gameMascotAt(lv - 1), "#FFE0F7", "الرفيق", "champPet", "يكبر مع كلّ مستوى", "champPetSub")}
        </div>`);
};
window.chooseChamp = (k) => {
    if (!_game) return;
    document.querySelectorAll(".gb-modal-bg").forEach(m => m.remove());
    if (k === "pet") { _game.champ = "pet"; gameSave(); renderGameBar(); return window.openPetGrid(); }
    _game.champ = k; _champAnim = true; gameSave(); renderGameBar();
    gameSound("fanfare");
    setTimeout(() => gameSay(`${champEmoji()} ${biH("بطلك جاهز! كلّ نجمة تجعله أقوى", "champHello")}`), 300);
};

Object.assign(DYNAMIC_I18N, {
    champChoose:  { fr:"Choisis ton champion", nl:"Kies je kampioen", en:"Choose your champion", es:"Elige tu campeón" },
    champSub:     { fr:"Tes étoiles restent, tu peux changer quand tu veux", nl:"Je sterren blijven, je mag altijd wisselen", en:"Your stars stay, you can change anytime", es:"Tus estrellas se quedan, puedes cambiar cuando quieras" },
    champLift:    { fr:"L'haltérophile", nl:"De gewichtheffer", en:"The weightlifter", es:"El halterófilo" },
    champLiftSub: { fr:"Le poids monte quand j'apprends", nl:"Het gewicht stijgt als ik leer", en:"The weight goes up as I learn", es:"El peso sube cuando aprendo" },
    champDuel:    { fr:"Le duel d'escrime", nl:"Het schermduel", en:"The fencing duel", es:"El duelo de esgrima" },
    champDuelSub: { fr:"Chaque bonne réponse = une touche", nl:"Elk goed antwoord = een treffer", en:"Every right answer = a hit", es:"Cada respuesta correcta = un tocado" },
    champPet:     { fr:"Le compagnon", nl:"Het maatje", en:"The buddy", es:"El compañero" },
    champPetSub:  { fr:"Il grandit à chaque niveau", nl:"Het groeit bij elk niveau", en:"It grows at every level", es:"Crece en cada nivel" },
    champOk:      { fr:"réussi !", nl:"gelukt!", en:"lifted!", es:"¡logrado!" },
    champMini:    { fr:"Bravo ! Tu deviens plus fort", nl:"Goed zo! Je wordt sterker", en:"Well done! You're getting stronger", es:"¡Bravo! Te vuelves más fuerte" },
    champMedal:   { fr:"Nouveau poids soulevé ! Tu es un champion", nl:"Nieuw gewicht getild! Je bent een kampioen", en:"New weight lifted! You're a champion", es:"¡Nuevo peso levantado! Eres un campeón" },
    champLegend:  { fr:"Légende !", nl:"Legende!", en:"Legend!", es:"¡Leyenda!" },
    champYou:     { fr:"Toi", nl:"Jij", en:"You", es:"Tú" },
    champOpp:     { fr:"Adversaire", nl:"Tegenstander", en:"Opponent", es:"Rival" },
    champLeftN:   { fr:"Encore {n} touches pour gagner", nl:"Nog {n} treffers om te winnen", en:"{n} more hits to win", es:"Faltan {n} tocados para ganar" },
    champOppN:    { fr:"Adversaire n°{n}", nl:"Tegenstander nr. {n}", en:"Opponent #{n}", es:"Rival n.º {n}" },
    champTouches: { fr:"touches pour gagner", nl:"treffers om te winnen", en:"hits to win", es:"tocados para ganar" },
    champWins:    { fr:"duels gagnés", nl:"duels gewonnen", en:"duels won", es:"duelos ganados" },
    champDuelWon: { fr:"Duel gagné !", nl:"Duel gewonnen!", en:"Duel won!", es:"¡Duelo ganado!" },
    champNextOpp: { fr:"un adversaire plus fort t'attend", nl:"een sterkere tegenstander wacht", en:"a stronger opponent awaits", es:"te espera un rival más fuerte" },
    champHello:   { fr:"Ton champion est prêt ! Chaque étoile le rend plus fort", nl:"Je kampioen is klaar! Elke ster maakt hem sterker", en:"Your champion is ready! Every star makes them stronger", es:"¡Tu campeón está listo! Cada estrella lo hace más fuerte" },
});


// ============================================================
//  🧩 NIVEAU 2 · MODULE 1 — « LIRE DES MOTS »
//  40 mots enregistrés par le professeur (sons/mots/<id>.mp3), en 3 groupes.
//  Activités : Apprendre (le mot s'assemble lettre par lettre) · Construis le mot ·
//  Quel mot entends-tu ? · Petit test (8/10 → badge « Lecteur de mots »).
//  Progression enregistrée dans eleves/<id>.words = { learned:[ids], best:n }
// ============================================================
const WORDS1 = [
  // Groupe A — mots courts, sans soukoun
  ["bab","بَاب","🚪","A",{fr:"porte",nl:"deur",en:"door",es:"puerta"}],
  ["nar","نَار","🔥","A",{fr:"feu",nl:"vuur",en:"fire",es:"fuego"}],
  ["dar","دَار","🏠","A",{fr:"maison",nl:"huis",en:"house",es:"casa"}],
  ["nur","نُور","💡","A",{fr:"lumière",nl:"licht",en:"light",es:"luz"}],
  ["fil","فِيل","🐘","A",{fr:"éléphant",nl:"olifant",en:"elephant",es:"elefante"}],
  ["dik","دِيك","🐓","A",{fr:"coq",nl:"haan",en:"rooster",es:"gallo"}],
  ["qalam","قَلَم","✏️","A",{fr:"stylo",nl:"pen",en:"pen",es:"bolígrafo"}],
  ["walad","وَلَد","👦","A",{fr:"garçon",nl:"jongen",en:"boy",es:"niño"}],
  ["jamal","جَمَل","🐫","A",{fr:"chameau",nl:"kameel",en:"camel",es:"camello"}],
  ["asad","أَسَد","🦁","A",{fr:"lion",nl:"leeuw",en:"lion",es:"león"}],
  ["qamar","قَمَر","🌙","A",{fr:"lune",nl:"maan",en:"moon",es:"luna"}],
  ["laban","لَبَن","🥛","A",{fr:"lait",nl:"melk",en:"milk",es:"leche"}],
  ["asal","عَسَل","🍯","A",{fr:"miel",nl:"honing",en:"honey",es:"miel"}],
  ["samak","سَمَك","🐟","A",{fr:"poisson",nl:"vis",en:"fish",es:"pez"}],
  ["udhun","أُذُن","👂","A",{fr:"oreille",nl:"oor",en:"ear",es:"oreja"}],
  // Groupe B — avec un soukoun
  ["bayt","بَيْت","🏡","B",{fr:"maison",nl:"huis",en:"home",es:"hogar"}],
  ["ayn","عَيْن","👁️","B",{fr:"œil",nl:"oog",en:"eye",es:"ojo"}],
  ["bahr","بَحْر","🌊","B",{fr:"mer",nl:"zee",en:"sea",es:"mar"}],
  ["shams","شَمْس","☀️","B",{fr:"soleil",nl:"zon",en:"sun",es:"sol"}],
  ["khubz","خُبْز","🍞","B",{fr:"pain",nl:"brood",en:"bread",es:"pan"}],
  ["kalb","كَلْب","🐕","B",{fr:"chien",nl:"hond",en:"dog",es:"perro"}],
  ["tamr","تَمْر","🌴","B",{fr:"dattes",nl:"dadels",en:"dates",es:"dátiles"}],
  ["qird","قِرْد","🐒","B",{fr:"singe",nl:"aap",en:"monkey",es:"mono"}],
  ["tabl","طَبْل","🥁","B",{fr:"tambour",nl:"trommel",en:"drum",es:"tambor"}],
  ["zarf","ظَرْف","✉️","B",{fr:"enveloppe",nl:"envelop",en:"envelope",es:"sobre"}],
  ["shaar","شَعْر","💇","B",{fr:"cheveux",nl:"haar",en:"hair",es:"pelo"}],
  // Groupe C — mots plus longs
  ["kitab","كِتَاب","📖","C",{fr:"livre",nl:"boek",en:"book",es:"libro"}],
  ["qamis","قَمِيص","👕","C",{fr:"chemise",nl:"hemd",en:"shirt",es:"camisa"}],
  ["sarir","سَرِير","🛏️","C",{fr:"lit",nl:"bed",en:"bed",es:"cama"}],
  ["sadiq","صَدِيق","🤝","C",{fr:"ami",nl:"vriend",en:"friend",es:"amigo"}],
  ["hisan","حِصَان","🐎","C",{fr:"cheval",nl:"paard",en:"horse",es:"caballo"}],
  ["ghazal","غَزَال","🦌","C",{fr:"gazelle",nl:"gazelle",en:"gazelle",es:"gacela"}],
  ["hilal","هِلَال","🌒","C",{fr:"croissant de lune",nl:"maansikkel",en:"crescent",es:"media luna"}],
  ["arnab","أَرْنَب","🐇","C",{fr:"lapin",nl:"konijn",en:"rabbit",es:"conejo"}],
  ["thalab","ثَعْلَب","🦊","C",{fr:"renard",nl:"vos",en:"fox",es:"zorro"}],
  ["masjid","مَسْجِد","🕌","C",{fr:"mosquée",nl:"moskee",en:"mosque",es:"mezquita"}],
  ["difda","ضِفْدَع","🐸","C",{fr:"grenouille",nl:"kikker",en:"frog",es:"rana"}],
  ["usfur","عُصْفُور","🐦","C",{fr:"moineau",nl:"mus",en:"sparrow",es:"gorrión"}],
  ["miftah","مِفْتَاح","🔑","C",{fr:"clé",nl:"sleutel",en:"key",es:"llave"}],
  ["misbah","مِصْبَاح","🪔","C",{fr:"lampe",nl:"lamp",en:"lamp",es:"lámpara"}],
].map(([id, ar, e, grp, tr]) => ({ id, ar: ar + "\u064C", e, grp, tr })); // + tanwin damma (ٌ) : les mots sont lus « kitābun »
const WORD_GROUPS = [
    { g:"A", ar:"كلمات قصيرة", tr:{ fr:"Mots courts", nl:"Korte woorden", en:"Short words", es:"Palabras cortas" } },
    { g:"B", ar:"مع السكون", tr:{ fr:"Avec un soukoun", nl:"Met een soekoen", en:"With a sukun", es:"Con sukún" } },
    { g:"C", ar:"كلمات أطول", tr:{ fr:"Mots plus longs", nl:"Langere woorden", en:"Longer words", es:"Palabras más largas" } },
];
// Module 2 — les règles de lecture (mots lus avec leur voyelle finale, exactement comme écrits)
const WORDS2 = [
  ["al_tamr","التَّمْرُ","🌴","D",{fr:"les dattes",nl:"de dadels",en:"the dates",es:"los dátiles"}],
  ["al_thalab","الثَّعْلَبُ","🦊","D",{fr:"le renard",nl:"de vos",en:"the fox",es:"el zorro"}],
  ["al_dik","الدِّيكُ","🐓","D",{fr:"le coq",nl:"de haan",en:"the rooster",es:"el gallo"}],
  ["al_dhahab","الذَّهَبُ","🪙","D",{fr:"l'or",nl:"het goud",en:"the gold",es:"el oro"}],
  ["al_rajul","الرَّجُلُ","👨","D",{fr:"l'homme",nl:"de man",en:"the man",es:"el hombre"}],
  ["al_zayt","الزَّيْتُ","🫒","D",{fr:"l'huile",nl:"de olie",en:"the oil",es:"el aceite"}],
  ["al_samak","السَّمَكُ","🐟","D",{fr:"le poisson",nl:"de vis",en:"the fish",es:"el pescado"}],
  ["al_shams","الشَّمْسُ","☀️","D",{fr:"le soleil",nl:"de zon",en:"the sun",es:"el sol"}],
  ["al_sadiq","الصَّدِيقُ","🤝","D",{fr:"l'ami",nl:"de vriend",en:"the friend",es:"el amigo"}],
  ["al_difda","الضِّفْدَعُ","🐸","D",{fr:"la grenouille",nl:"de kikker",en:"the frog",es:"la rana"}],
  ["al_tabl","الطَّبْلُ","🥁","D",{fr:"le tambour",nl:"de trommel",en:"the drum",es:"el tambor"}],
  ["al_zarf","الظَّرْفُ","✉️","D",{fr:"l'enveloppe",nl:"de envelop",en:"the envelope",es:"el sobre"}],
  ["al_laban","اللَّبَنُ","🥛","D",{fr:"le lait",nl:"de melk",en:"the milk",es:"la leche"}],
  ["al_nur","النُّورُ","💡","D",{fr:"la lumière",nl:"het licht",en:"the light",es:"la luz"}],
  ["al_asad","الْأَسَدُ","🦁","E",{fr:"le lion",nl:"de leeuw",en:"the lion",es:"el león"}],
  ["al_bab","الْبَابُ","🚪","E",{fr:"la porte",nl:"de deur",en:"the door",es:"la puerta"}],
  ["al_jamal","الْجَمَلُ","🐫","E",{fr:"le chameau",nl:"de kameel",en:"the camel",es:"el camello"}],
  ["al_hisan","الْحِصَانُ","🐎","E",{fr:"le cheval",nl:"het paard",en:"the horse",es:"el caballo"}],
  ["al_khubz","الْخُبْزُ","🍞","E",{fr:"le pain",nl:"het brood",en:"the bread",es:"el pan"}],
  ["al_ayn","الْعَيْنُ","👁️","E",{fr:"l'œil",nl:"het oog",en:"the eye",es:"el ojo"}],
  ["al_ghazal","الْغَزَالُ","🦌","E",{fr:"la gazelle",nl:"de gazelle",en:"the gazelle",es:"la gacela"}],
  ["al_fil","الْفِيلُ","🐘","E",{fr:"l'éléphant",nl:"de olifant",en:"the elephant",es:"el elefante"}],
  ["al_qamar","الْقَمَرُ","🌙","E",{fr:"la lune",nl:"de maan",en:"the moon",es:"la luna"}],
  ["al_kitab","الْكِتَابُ","📖","E",{fr:"le livre",nl:"het boek",en:"the book",es:"el libro"}],
  ["al_masjid","الْمَسْجِدُ","🕌","E",{fr:"la mosquée",nl:"de moskee",en:"the mosque",es:"la mezquita"}],
  ["al_hilal","الْهِلَالُ","🌒","E",{fr:"le croissant de lune",nl:"de maansikkel",en:"the crescent",es:"la media luna"}],
  ["al_walad","الْوَلَدُ","👦","E",{fr:"le garçon",nl:"de jongen",en:"the boy",es:"el niño"}],
  ["al_yad","الْيَدُ","✋","E",{fr:"la main",nl:"de hand",en:"the hand",es:"la mano"}],
  ["madrasa","مَدْرَسَةٌ","🏫","F",{fr:"école",nl:"school",en:"school",es:"escuela"}],
  ["shajara","شَجَرَةٌ","🌳","F",{fr:"arbre",nl:"boom",en:"tree",es:"árbol"}],
  ["baqara","بَقَرَةٌ","🐄","F",{fr:"vache",nl:"koe",en:"cow",es:"vaca"}],
  ["warda","وَرْدَةٌ","🌹","F",{fr:"rose",nl:"roos",en:"rose",es:"rosa"}],
  ["nafidha","نَافِذَةٌ","🪟","F",{fr:"fenêtre",nl:"raam",en:"window",es:"ventana"}],
  ["maa","مَاءٌ","💧","F",{fr:"eau",nl:"water",en:"water",es:"agua"}],
  ["samaa","سَمَاءٌ","🌌","F",{fr:"ciel",nl:"hemel",en:"sky",es:"cielo"}],
  ["halwa","حَلْوَى","🍬","F",{fr:"bonbons",nl:"snoep",en:"sweets",es:"dulces"}],
].map(([id, ar, e, grp, tr]) => ({ id, ar, e, grp, tr, mod: 2 }));
WORDS1.forEach(w => w.mod = 1);
const WORD_GROUPS2 = [
    { g:"D", ar:"☀️ اللام الشمسية — لا نقرأ اللام", tr:{ fr:"ال solaire : on n'entend pas le ل", nl:"Zon-ال: je hoort de ل niet", en:"Sun ال: the ل is silent", es:"ال solar: la ل no se oye" } },
    { g:"E", ar:"🌙 اللام القمرية — نقرأ اللام", tr:{ fr:"ال lunaire : on entend le ل", nl:"Maan-ال: je hoort de ل", en:"Moon ال: the ل is heard", es:"ال lunar: la ل se oye" } },
    { g:"F", ar:"ة ، ء ، ى", tr:{ fr:"ة, ء et ى", nl:"ة, ء en ى", en:"ة, ء and ى", es:"ة, ء y ى" } },
];
const WORDS3 = [
  ["fam_ab","أَبٌ","👨","fam",{fr:"père",nl:"vader",en:"father",es:"padre"}],
  ["fam_umm","أُمٌّ","👩","fam",{fr:"mère",nl:"moeder",en:"mother",es:"madre"}],
  ["fam_akh","أَخٌ","👦","fam",{fr:"frère",nl:"broer",en:"brother",es:"hermano"}],
  ["fam_ukht","أُخْتٌ","👧","fam",{fr:"sœur",nl:"zus",en:"sister",es:"hermana"}],
  ["fam_jadd","جَدٌّ","👴","fam",{fr:"grand-père",nl:"opa",en:"grandfather",es:"abuelo"}],
  ["fam_jadda","جَدَّةٌ","👵","fam",{fr:"grand-mère",nl:"oma",en:"grandmother",es:"abuela"}],
  ["fam_ibn","اِبْنٌ","👨‍👦","fam",{fr:"fils",nl:"zoon",en:"son",es:"hijo"}],
  ["fam_bint","بِنْتٌ","👩‍👧","fam",{fr:"fille",nl:"dochter",en:"daughter",es:"hija"}],
  ["fam_amm","عَمٌّ","👨‍🦱","fam",{fr:"oncle (paternel)",nl:"oom (vaderskant)",en:"uncle (father's side)",es:"tío (paterno)"}],
  ["fam_khal","خَالٌ","🧔","fam",{fr:"oncle (maternel)",nl:"oom (moederskant)",en:"uncle (mother's side)",es:"tío (materno)"}],
  ["dar_ghurfa","غُرْفَةٌ","🛏️","dar",{fr:"chambre",nl:"kamer",en:"room",es:"habitación"}],
  ["dar_matbakh","مَطْبَخٌ","🍳","dar",{fr:"cuisine",nl:"keuken",en:"kitchen",es:"cocina"}],
  ["dar_hammam","حَمَّامٌ","🛁","dar",{fr:"salle de bain",nl:"badkamer",en:"bathroom",es:"baño"}],
  ["dar_kursi","كُرْسِيٌّ","🪑","dar",{fr:"chaise",nl:"stoel",en:"chair",es:"silla"}],
  ["dar_tawila","طَاوِلَةٌ","🍽️","dar",{fr:"table",nl:"tafel",en:"table",es:"mesa"}],
  ["dar_thallaja","ثَلَّاجَةٌ","🧊","dar",{fr:"frigo",nl:"koelkast",en:"fridge",es:"nevera"}],
  ["dar_sajjada","سَجَّادَةٌ","🧶","dar",{fr:"tapis",nl:"tapijt",en:"carpet",es:"alfombra"}],
  ["dar_hadiqa","حَدِيقَةٌ","🌷","dar",{fr:"jardin",nl:"tuin",en:"garden",es:"jardín"}],
  ["dar_daraj","دَرَجٌ","🪜","dar",{fr:"escalier",nl:"trap",en:"stairs",es:"escalera"}],
  ["dar_mirah","مِرْآةٌ","🪞","dar",{fr:"miroir",nl:"spiegel",en:"mirror",es:"espejo"}],
  ["sch_muallim","مُعَلِّمٌ","🧑‍🏫","sch",{fr:"professeur",nl:"leraar",en:"teacher",es:"profesor"}],
  ["sch_tilmidh","تِلْمِيذٌ","🧑‍🎓","sch",{fr:"élève",nl:"leerling",en:"pupil",es:"alumno"}],
  ["sch_qism","قِسْمٌ","🏫","sch",{fr:"classe",nl:"klas",en:"class",es:"clase"}],
  ["sch_daftar","دَفْتَرٌ","📓","sch",{fr:"cahier",nl:"schrift",en:"notebook",es:"cuaderno"}],
  ["sch_mistara","مِسْطَرَةٌ","📏","sch",{fr:"latte",nl:"lat",en:"ruler",es:"regla"}],
  ["sch_mimhat","مِمْحَاةٌ","🧽","sch",{fr:"gomme",nl:"gom",en:"eraser",es:"goma"}],
  ["sch_haqiba","حَقِيبَةٌ","🎒","sch",{fr:"cartable",nl:"boekentas",en:"school bag",es:"mochila"}],
  ["sch_sabbura","سَبُّورَةٌ","⬛","sch",{fr:"tableau",nl:"bord",en:"board",es:"pizarra"}],
  ["sch_miqlama","مِقْلَمَةٌ","✏️","sch",{fr:"plumier",nl:"pennenzak",en:"pencil case",es:"estuche"}],
  ["sch_dars","دَرْسٌ","📚","sch",{fr:"leçon",nl:"les",en:"lesson",es:"lección"}],
  ["col_ahmar","أَحْمَرُ","🔴","col",{fr:"rouge",nl:"rood",en:"red",es:"rojo"}],
  ["col_azraq","أَزْرَقُ","🔵","col",{fr:"bleu",nl:"blauw",en:"blue",es:"azul"}],
  ["col_asfar","أَصْفَرُ","🟡","col",{fr:"jaune",nl:"geel",en:"yellow",es:"amarillo"}],
  ["col_akhdar","أَخْضَرُ","🟢","col",{fr:"vert",nl:"groen",en:"green",es:"verde"}],
  ["col_abyad","أَبْيَضُ","⚪","col",{fr:"blanc",nl:"wit",en:"white",es:"blanco"}],
  ["col_aswad","أَسْوَدُ","⚫","col",{fr:"noir",nl:"zwart",en:"black",es:"negro"}],
  ["col_burtuqali","بُرْتُقَالِيٌّ","🟠","col",{fr:"orange",nl:"oranje",en:"orange",es:"naranja"}],
  ["col_banafsaji","بَنَفْسَجِيٌّ","🟣","col",{fr:"violet",nl:"paars",en:"purple",es:"morado"}],
  ["col_wardi","وَرْدِيٌّ","🌸","col",{fr:"rose",nl:"roze",en:"pink",es:"rosa"}],
  ["col_bunni","بُنِّيٌّ","🟤","col",{fr:"brun",nl:"bruin",en:"brown",es:"marrón"}],
  ["num_1","وَاحِدٌ","1️⃣","num",{fr:"un",nl:"een",en:"one",es:"uno"}],
  ["num_2","اِثْنَانِ","2️⃣","num",{fr:"deux",nl:"twee",en:"two",es:"dos"}],
  ["num_3","ثَلَاثَةٌ","3️⃣","num",{fr:"trois",nl:"drie",en:"three",es:"tres"}],
  ["num_4","أَرْبَعَةٌ","4️⃣","num",{fr:"quatre",nl:"vier",en:"four",es:"cuatro"}],
  ["num_5","خَمْسَةٌ","5️⃣","num",{fr:"cinq",nl:"vijf",en:"five",es:"cinco"}],
  ["num_6","سِتَّةٌ","6️⃣","num",{fr:"six",nl:"zes",en:"six",es:"seis"}],
  ["num_7","سَبْعَةٌ","7️⃣","num",{fr:"sept",nl:"zeven",en:"seven",es:"siete"}],
  ["num_8","ثَمَانِيَةٌ","8️⃣","num",{fr:"huit",nl:"acht",en:"eight",es:"ocho"}],
  ["num_9","تِسْعَةٌ","9️⃣","num",{fr:"neuf",nl:"negen",en:"nine",es:"nueve"}],
  ["num_10","عَشَرَةٌ","🔟","num",{fr:"dix",nl:"tien",en:"ten",es:"diez"}],
  ["body_ras","رَأْسٌ","👤","body",{fr:"tête",nl:"hoofd",en:"head",es:"cabeza"}],
  ["body_wajh","وَجْهٌ","😊","body",{fr:"visage",nl:"gezicht",en:"face",es:"cara"}],
  ["body_anf","أَنْفٌ","👃","body",{fr:"nez",nl:"neus",en:"nose",es:"nariz"}],
  ["body_fam","فَمٌ","👄","body",{fr:"bouche",nl:"mond",en:"mouth",es:"boca"}],
  ["body_sinn","سِنٌّ","🦷","body",{fr:"dent",nl:"tand",en:"tooth",es:"diente"}],
  ["body_lisan","لِسَانٌ","👅","body",{fr:"langue",nl:"tong",en:"tongue",es:"lengua"}],
  ["body_raqaba","رَقَبَةٌ","🦒","body",{fr:"cou",nl:"nek",en:"neck",es:"cuello"}],
  ["body_batn","بَطْنٌ","🧍","body",{fr:"ventre",nl:"buik",en:"belly",es:"barriga"}],
  ["body_rijl","رِجْلٌ","🦵","body",{fr:"jambe",nl:"been",en:"leg",es:"pierna"}],
  ["body_isba","إِصْبَعٌ","☝️","body",{fr:"doigt",nl:"vinger",en:"finger",es:"dedo"}],
  ["food_tuffaha","تُفَّاحَةٌ","🍎","food",{fr:"pomme",nl:"appel",en:"apple",es:"manzana"}],
  ["food_mawza","مَوْزَةٌ","🍌","food",{fr:"banane",nl:"banaan",en:"banana",es:"plátano"}],
  ["food_burtuqala","بُرْتُقَالَةٌ","🍊","food",{fr:"orange",nl:"sinaasappel",en:"orange",es:"naranja"}],
  ["food_inab","عِنَبٌ","🍇","food",{fr:"raisin",nl:"druiven",en:"grapes",es:"uvas"}],
  ["food_aruzz","أَرُزٌّ","🍚","food",{fr:"riz",nl:"rijst",en:"rice",es:"arroz"}],
  ["food_lahm","لَحْمٌ","🥩","food",{fr:"viande",nl:"vlees",en:"meat",es:"carne"}],
  ["food_dajaj","دَجَاجٌ","🍗","food",{fr:"poulet",nl:"kip",en:"chicken",es:"pollo"}],
  ["food_bayd","بَيْضٌ","🥚","food",{fr:"œufs",nl:"eieren",en:"eggs",es:"huevos"}],
  ["food_jubn","جُبْنٌ","🧀","food",{fr:"fromage",nl:"kaas",en:"cheese",es:"queso"}],
  ["food_asir","عَصِيرٌ","🧃","food",{fr:"jus",nl:"sap",en:"juice",es:"zumo"}]
].map(([id, ar, e, grp, tr]) => ({ id, ar, e, grp, tr, mod: 3 }));
const WORD_GROUPS3 = [
    { g:"fam",  e:"👨‍👩‍👧", ar:"العائلة", tr:{ fr:"La famille", nl:"Het gezin", en:"Family", es:"La familia" } },
    { g:"dar",  e:"🏠", ar:"البيت",   tr:{ fr:"La maison", nl:"Het huis", en:"The house", es:"La casa" } },
    { g:"sch",  e:"🏫", ar:"المدرسة", tr:{ fr:"L'école", nl:"De school", en:"School", es:"La escuela" } },
    { g:"col",  e:"🎨", ar:"الألوان", tr:{ fr:"Les couleurs", nl:"De kleuren", en:"Colours", es:"Los colores" } },
    { g:"num",  e:"🔢", ar:"الأعداد", tr:{ fr:"Les nombres", nl:"De getallen", en:"Numbers", es:"Los números" } },
    { g:"body", e:"🧍", ar:"الجسم",   tr:{ fr:"Le corps", nl:"Het lichaam", en:"The body", es:"El cuerpo" } },
    { g:"food", e:"🍎", ar:"الطعام",  tr:{ fr:"Les aliments", nl:"Het eten", en:"Food", es:"La comida" } },
];
const wList = (m = W.mod) => m === 5 ? WORDS5 : m === 4 ? SENTS4 : m === 3 ? WORDS3 : m === 2 ? WORDS2 : WORDS1;
const wordById = id => WORDS1.find(w => w.id === id) || WORDS2.find(w => w.id === id) || WORDS3.find(w => w.id === id);
// Le mot avec la règle mise en couleur : ل muet en gris (solaire), ل prononcé en vert (lunaire), ة ء ى en orange
function wordRuleHtml(w) {
    // \u200D (liant invisible) : garde les lettres attachées malgré le changement de couleur
    const J = "\u200D";
    if (w.grp === "D") return `<span class="r-mute">ا</span><span class="r-mute">ل${J}</span>${J}${w.ar.slice(2)}`;
    if (w.grp === "E") return `ا<span class="r-say">لْ${J}</span>${J}${w.ar.slice(3)}`;
    if (w.grp === "F") return w.ar.replace(/([ةى])/, `${J}<span class="r-end">${J}$1</span>`).replace(/ء/, `<span class="r-end">ء</span>`);
    return w.ar;
}
function bi2(ar, key) {
    const tr = currentUILang && DYNAMIC_I18N[key]?.[currentUILang];
    return `<span class="l-ar" dir="rtl">${ar}</span>${tr ? `<span class="l-tr" dir="ltr">${tr}</span>` : ""}`;
}
function wordRuleNote(w) {
    if (w.grp === "D") return `☀️ ${bi2("لامٌ شمسية: لا نقرأ اللام", "rSun")}`;
    if (w.grp === "E") return `🌙 ${bi2("لامٌ قمرية: نقرأ اللام", "rMoon")}`;
    if (w.ar.includes("ة")) return `🔸 ${bi2("التاء المربوطة في آخر الكلمة", "rTa")}`;
    if (w.ar.includes("ء")) return `🔸 ${bi2("الهمزة على السطر", "rHamza")}`;
    if (w.ar.includes("ى")) return `🔸 ${bi2("الألف المقصورة تُقرأ ألفًا", "rAlif")}`;
    return "";
}
const wordMeaning = w => (currentUILang && w.tr[currentUILang]) || "";
// Découpe un mot en lettres, chacune avec ses voyelles (ب + َ = « بَ »)
function wordLetters(ar) {
    const out = [];
    for (const ch of ar) { if (/[ً-ْٰ]/.test(ch) && out.length) out[out.length - 1] += ch; else out.push(ch); }
    return out;
}
const W = { mod: 1, prog: { learned: [], best: 0 }, idx: 0, audio: null, timers: [], q: null };
// Passe à la suite seulement quand le mot en cours a fini d'être prononcé (sinon la fin du mot était coupée)
function wordAfter(fn, minMs) {
    const t0 = Date.now();
    const go = () => { const a = W.audio; if (a && !a.ended && !a.paused && Date.now() - t0 < 5000) return W.timers.push(setTimeout(go, 120)); W.timers.push(setTimeout(fn, 250)); };
    W.timers.push(setTimeout(go, minMs));
}
function wordsStop() { W.timers.forEach(clearTimeout); W.timers = []; if (W.audio) { try { W.audio.pause(); } catch (e) {} W.audio = null; } }
function wordPlay(id) {
    if (W.audio) { try { W.audio.pause(); } catch (e) {} }
    const a = new Audio(`sons/mots/${id}.mp3`); W.audio = a;
    a.onerror = () => { const w = wordById(id); if (w) trySpeechSynthesis(w.ar); };
    try { window.boostPlayer?.(a); } catch (e) {}
    a.play().catch(() => {});
    gameEvent("listen");
}
window.wordPlay = wordPlay;
async function wordsLoad() {
    try { const d = await getStudentData(currentUser); W.prog = Object.assign({ learned: [], best: 0, best2: 0, best4: 0, best5: 0, written: [], themes: {} }, d.words || {}); W.prog.themes = W.prog.themes || {}; }
    catch (e) { W.prog = { learned: [], best: 0 }; }
}
async function wordsSave() {
    setTimeout(() => updateLevel2Progress(), 50);
    try { const d = await getStudentData(currentUser); d.words = W.prog; d.lastActivity = new Date().toISOString(); await saveStudentData(currentUser, d); } catch (e) { console.warn("words save", e); }
}
const wTop = (title) => `<div class="w-top"><button class="bal-back" onclick="wordsHome()" aria-label="retour">⬅</button><h2>${title}</h2><span></span></div>`;

async function wordsHome() {
    wordsStop();
    const el = document.getElementById("words-root"); if (!el) return;
    el.innerHTML = `<div style="text-align:center;padding:40px">⏳</div>`;
    await wordsLoad();
    const L = wList(), n = W.prog.learned.filter(id => L.some(w => w.id === id)).length;
    const tabs = "";
    if (W.mod === 5) return writeHome(el);
    if (W.mod === 4) return sentHome(el);
    if (W.mod === 3) {
        const th = W.prog.themes || {}, okN = WORD_GROUPS3.filter(g => (th[g.g] || 0) >= 8).length;
        el.innerHTML = `
        <div class="games-head"><h2>🎨 ${biH("مفردات حسب المواضيع", "w3Title")}</h2><p>${biH("7 مواضيع، 10 كلمات في كلّ موضوع", "w3Sub")}</p></div>
        <div class="w-prog"><div class="w-prog-bar"><span style="width:${Math.round(n / L.length * 100)}%"></span></div><b dir="ltr">${n} / ${L.length}</b></div>
        <div class="games-list">
            <div class="game-card w-c1"><div class="gc-art">📖<span>أُمٌّ</span></div><h3>${biH("تعلّم الكلمات", "wLearn")}</h3><p>${biH("كلمة، صورة وصوت", "w3LearnS")}</p><button class="gc-play" onclick="wordsGrid()">▶</button></div>
            <div class="game-card w-c2"><div class="gc-art">🍎<span>؟</span></div><h3>${biH("الصورة والكلمة", "wPic")}</h3><p>${biH("انظر إلى الصورة واختر الكلمة", "wPicS")}</p><button class="gc-play" onclick="wordsThemePick('pic')">▶</button></div>
            <div class="game-card w-c3"><div class="gc-art">👂<span>؟</span></div><h3>${biH("أيّ كلمة تسمع؟", "wHear")}</h3><p>${biH("استمع واختر الكلمة الصحيحة", "wHearS")}</p><button class="gc-play" onclick="wordsThemePick('hear')">▶</button></div>
            <div class="game-card w-c4"><div class="gc-art">🏅<span dir="ltr">${okN}/7</span></div><h3>${biH("اختبار كلّ موضوع", "w3Test")}</h3><p>${biH("8 من 10 لكلّ موضوع", "w3TestS")}</p><button class="gc-play" onclick="wordsThemePick('test')">▶</button></div>
        </div>`;
        return;
    }
    if (W.mod === 2) {
        el.innerHTML = tabs + `
        <div class="games-head"><h2>☀️🌙 ${biH("قواعد القراءة", "w2Title")}</h2><p>${biH("ال الشمسية والقمرية، ة، ء، ى", "w2Sub")}</p></div>
        <div class="w-prog"><div class="w-prog-bar"><span style="width:${Math.round(n / L.length * 100)}%"></span></div><b dir="ltr">${n} / ${L.length}</b></div>
        <div class="games-list">
            <div class="game-card w-c1"><div class="gc-art">📖<span>الشَّمْسُ</span></div><h3>${biH("تعلّم الكلمات", "wLearn")}</h3><p>${biH("اكتشف القاعدة في كلّ كلمة", "w2LearnS")}</p><button class="gc-play" onclick="wordsGrid()">▶</button></div>
            <div class="game-card w-c2"><div class="gc-art">☀️<span>؟</span>🌙</div><h3>${biH("شمسية أم قمرية؟", "wSort")}</h3><p>${biH("استمع: هل تسمع اللام؟", "wSortS")}</p><button class="gc-play" onclick="wordsSortStart(false)">▶</button></div>
            <div class="game-card w-c3"><div class="gc-art">👂<span>؟</span></div><h3>${biH("أيّ كلمة تسمع؟", "wHear")}</h3><p>${biH("استمع واختر الكلمة الصحيحة", "wHearS")}</p><button class="gc-play" onclick="wordsHearStart(false)">▶</button></div>
            <div class="game-card w-c4"><div class="gc-art">🏅<span dir="ltr">${W.prog.best2 || 0}/10</span></div><h3>${biH("الاختبار الصغير", "wTest")}</h3><p>${biH("8 من 10 = وسام الشمس والقمر", "w2TestS")}</p><button class="gc-play" onclick="wordsSortStart(true)">▶</button></div>
        </div>`;
        return;
    }
    el.innerHTML = tabs + `
        <div class="games-head"><h2>🧩 ${biH("اقرأ الكلمات", "wTitle")}</h2><p>${biH("من الحروف إلى الكلمات", "wSub")}</p></div>
        <div class="w-prog"><div class="w-prog-bar"><span style="width:${Math.round(n / L.length * 100)}%"></span></div><b dir="ltr">${n} / ${L.length}</b></div>
        <div class="games-list">
            <div class="game-card w-c1"><div class="gc-art">📖<span>بَاب</span></div><h3>${biH("تعلّم الكلمات", "wLearn")}</h3><p>${biH("شاهد الحروف تتجمّع واستمع", "wLearnS")}</p><button class="gc-play" onclick="wordsGrid()">▶</button></div>
            <div class="game-card w-c2"><div class="gc-art">🧱<span>بـ ا ب</span></div><h3>${biH("ركّب الكلمة", "wBuild")}</h3><p>${biH("ضع الحروف في مكانها", "wBuildS")}</p><button class="gc-play" onclick="wordsBuildStart()">▶</button></div>
            <div class="game-card w-c3"><div class="gc-art">👂<span>؟</span></div><h3>${biH("أيّ كلمة تسمع؟", "wHear")}</h3><p>${biH("استمع واختر الكلمة الصحيحة", "wHearS")}</p><button class="gc-play" onclick="wordsHearStart(false)">▶</button></div>
            <div class="game-card w-c4"><div class="gc-art">🏅<span dir="ltr">${W.prog.best}/10</span></div><h3>${biH("الاختبار الصغير", "wTest")}</h3><p>${biH("8 من 10 = وسام قارئ الكلمات", "wTestS")}</p><button class="gc-play" onclick="wordsHearStart(true)">▶</button></div>
        </div>`;
}
window.wordsHome = wordsHome;
window.wordsMod = (m) => { W.mod = m; wordsHome(); };

// --- 📖 Apprendre ---
window.wordsGrid = () => {
    wordsStop();
    const el = document.getElementById("words-root");
    el.innerHTML = wTop(`📖 ${biH("تعلّم الكلمات", "wLearn")}`) + (W.mod === 3 ? WORD_GROUPS3 : W.mod === 2 ? WORD_GROUPS2 : WORD_GROUPS).map(gr => `
        <h3 class="w-grp"><span class="l-ar" dir="rtl">${gr.e ? gr.e + " " : ""}${gr.ar}</span>${currentUILang ? `<span class="l-tr" dir="ltr">${gr.tr[currentUILang]}</span>` : ""}</h3>
        <div class="w-grid ${W.mod >= 2 ? "w-grid2" : ""}">${wList().filter(w => w.grp === gr.g).map(w => `
            <button class="w-tile ${W.prog.learned.includes(w.id) ? "on" : ""}" onclick="wordOpen('${w.id}')"><i>${w.e}</i><b>${W.mod === 2 ? wordRuleHtml(w) : w.ar}</b></button>`).join("")}</div>`).join("");
};
window.wordOpen = (id) => {
    wordsStop();
    const w0 = wordById(id); W.mod = w0.mod;
    const L = wList(); W.idx = L.findIndex(w => w.id === id);
    const w = L[W.idx], parts = wordLetters(w.ar), learned = W.prog.learned.includes(w.id);
    const el = document.getElementById("words-root");
    el.innerHTML = wTop(`${w.e}`) + `
        <div class="w-card">
            <div class="w-parts">${parts.map((p, i) => `<span class="w-part" style="animation-delay:${i * .45}s">${p}</span>`).join("")}</div>
            <div class="w-arrow" style="animation-delay:${parts.length * .45}s">⬇</div>
            <div class="w-word" style="animation-delay:${parts.length * .45 + .3}s">${w.mod === 2 ? wordRuleHtml(w) : w.ar}</div>
            ${w.mod === 2 ? `<div class="w-rule">${wordRuleNote(w)}</div>` : ""}
            <div class="w-emoji">${w.e}</div>
            ${wordMeaning(w) ? `<div class="w-mean">${wordMeaning(w)}</div>` : ""}
            <div class="w-btns">
                <button class="bal-listen" onclick="wordPlay('${w.id}')">🔊 ${biH("استمع", "wListen")}</button>
                <button class="gc-play ${learned ? "w-done" : ""}" onclick="wordLearned()">${learned ? "✅" : "✅ " + biH("قرأتها!", "wGotIt")}</button>
            </div>
            <div class="w-nav">
                <button class="bal-back" onclick="wordStep(1)">➡</button>
                <span dir="ltr">${W.idx + 1} / ${L.length}</span>
                <button class="bal-back" onclick="wordStep(-1)">⬅</button>
            </div>
        </div>`;
    W.timers.push(setTimeout(() => wordPlay(w.id), parts.length * 450 + 500));
};
window.wordStep = (d) => { const L = wList(), i = (W.idx + d + L.length) % L.length; wordOpen(L[i].id); };
window.wordLearned = async () => {
    const L = wList(), w = L[W.idx];
    if (!W.prog.learned.includes(w.id)) {
        W.prog.learned.push(w.id);
        gameEvent("wordLearn");
        await wordsSave();
        gameConfetti?.();
    }
    wordAfter(() => { if (W.idx < L.length - 1) wordStep(1); else wordsGrid(); }, 150);
};

// --- 🧱 Construis le mot ---
window.wordsBuildStart = () => { W.q = { mode: "build", round: 0, total: 8, score: 0, list: shuffle([...WORDS1]).slice(0, 8) }; wordsBuildRound(); };
function wordsBuildRound() {
    wordsStop();
    const q = W.q; if (q.round >= q.total) return wordsEnd(`🧱 ${biH("ركّب الكلمة", "wBuild")}`, q.score, q.total);
    const w = q.list[q.round], parts = wordLetters(w.ar);
    q.cur = { w, parts, pos: 0, used: [] };
    const tiles = shuffle(parts.map((p, i) => ({ p, i })));
    const el = document.getElementById("words-root");
    el.innerHTML = wTop(`🧱 <span dir="ltr">${q.round + 1} / ${q.total}</span>`) + `
        <div class="w-card">
            <div class="w-emoji big">${w.e}</div>
            <button class="bal-listen" onclick="wordPlay('${w.id}')">🔊 ${biH("استمع", "wListen")}</button>
            <div class="w-slots" dir="rtl">${parts.map((_, i) => `<span class="w-slot" id="ws-${i}"></span>`).join("")}</div>
            <div class="w-pool">${tiles.map((t, k) => `<button class="w-part w-pick" id="wp-${k}" onclick="wordsPick(${k}, '${t.p}')">${t.p}</button>`).join("")}</div>
        </div>`;
    W.timers.push(setTimeout(() => wordPlay(w.id), 400));
}
window.wordsPick = (k, p) => {
    const c = W.q.cur, btn = document.getElementById("wp-" + k);
    if (!btn || btn.disabled) return;
    if (p === c.parts[c.pos]) {
        btn.disabled = true; btn.classList.add("w-used");
        const slot = document.getElementById("ws-" + c.pos); slot.textContent = p; slot.classList.add("on");
        c.pos++;
        if (c.pos === c.parts.length) {
            if (!c.miss) W.q.score++;
            gameEvent("wordRight"); gameSound("ok");
            document.querySelector(".w-slots").classList.add("w-win");
            W.timers.push(setTimeout(() => wordPlay(c.w.id), 200));
            wordAfter(() => { W.q.round++; wordsBuildRound(); }, 1900);
        }
    } else { c.miss = true; btn.classList.remove("wobble"); void btn.offsetWidth; btn.classList.add("wobble"); gameSound("no"); }
};

// --- ☀️🌙 Solaire ou lunaire ? (et le petit test du module 2 : 10 mots, 8 bons = badge 🌗) ---
window.wordsSortStart = (test) => {
    const pool = WORDS2.filter(w => w.grp === "D" || w.grp === "E");
    W.q = { mode: "sort", mod: 2, test, round: 0, total: 10, score: 0, list: shuffle([...pool]).slice(0, 10) };
    wordsSortRound();
};
function wordsSortRound() {
    wordsStop();
    const q = W.q; if (q.round >= q.total) return wordsEnd(q.test ? `🏅 ${biH("الاختبار الصغير", "wTest")}` : `☀️🌙 ${biH("شمسية أم قمرية؟", "wSort")}`, q.score, q.total);
    const w = q.list[q.round];
    q.cur = { w, done: false };
    const el = document.getElementById("words-root");
    el.innerHTML = wTop(`${q.test ? "🏅" : "☀️🌙"} <span dir="ltr">${q.round + 1} / ${q.total}</span>`) + `
        <div class="w-card">
            <div class="w-emoji">${w.e}</div>
            <div class="w-word w-word-now">${w.ar}</div>
            <button class="bal-listen" onclick="wordPlay('${w.id}')">🔊 ${biH("استمع", "wListen")}</button>
            <p class="w-q">${bi2("هل تسمع اللام؟", "wSortQ")}</p>
            <div class="w-sort">
                <button class="w-sun" id="wsD" onclick="wordsSortAnswer('D')">☀️<b>${bi2("شمسية", "wSun")}</b><small>${bi2("لا أسمع اللام", "wSunS")}</small></button>
                <button class="w-moon" id="wsE" onclick="wordsSortAnswer('E')">🌙<b>${bi2("قمرية", "wMoonW")}</b><small>${bi2("أسمع اللام", "wMoonS")}</small></button>
            </div>
        </div>`;
    W.timers.push(setTimeout(() => wordPlay(w.id), 400));
}
window.wordsSortAnswer = (g) => {
    const q = W.q, c = q.cur; if (c.done) return;
    const ok = g === c.w.grp, b = document.getElementById("ws" + g);
    if (ok || q.test) {
        c.done = true;
        b.classList.add(ok ? "ok" : "bad"); if (!ok) document.getElementById("ws" + c.w.grp).classList.add("ok");
        if (ok && !c.miss) q.score++;
        if (ok && !q.test) gameEvent("wordRight");
        gameSound(ok ? "ok" : "no");
        const word = document.querySelector(".w-word-now"); if (word) word.innerHTML = wordRuleHtml(c.w);
        wordAfter(() => { q.round++; wordsSortRound(); }, ok ? 1300 : 2000);
    } else { c.miss = true; b.classList.add("bad"); b.disabled = true; gameSound("no"); }
};

// --- 🎨 Module 3 : choisir un thème, puis « Image → mot », « Quel mot entends-tu ? » ou le test du thème ---
window.wordsThemePick = (kind) => {
    const th = W.prog.themes || {};
    gameOpenSheet(`<h2>🎨 ${biH("اختر موضوعًا", "w3Pick")}</h2>
        <div class="w3-pick">${WORD_GROUPS3.map(g => `<button class="w3-theme" onclick="wordsThemeGo('${kind}','${g.g}')">
            <i>${g.e}</i><b>${bi2(g.ar, null)}${currentUILang ? `<small>${g.tr[currentUILang]}</small>` : ""}</b>
            ${kind === "test" ? `<span class="w3-best ${(th[g.g] || 0) >= 8 ? "ok" : ""}" dir="ltr">${(th[g.g] || 0) >= 8 ? "🏅" : ""} ${th[g.g] || 0}/10</span>` : ""}</button>`).join("")}</div>`);
};
window.wordsThemeGo = (kind, g) => {
    document.querySelectorAll(".gb-modal-bg").forEach(m => m.remove());
    const pool = shuffle(WORDS3.filter(w => w.grp === g));
    if (kind === "hear") { W.q = { mod: 3, theme: g, test: false, round: 0, total: 10, score: 0, list: pool }; return wordsHearRound(); }
    W.q = { mode: "pic", mod: 3, theme: g, test: kind === "test", round: 0, total: 10, score: 0, list: pool };
    wordsPicRound();
};
function wordsPicRound() {
    wordsStop();
    const q = W.q, gr = WORD_GROUPS3.find(x => x.g === q.theme);
    if (q.round >= q.total) return wordsEnd(`${gr.e} ${q.test ? "🏅 " : ""}${bi(gr.ar, null)}`, q.score, q.total);
    const w = q.list[q.round], opts = shuffle([w, ...shuffle(WORDS3.filter(x => x.grp === q.theme && x.id !== w.id)).slice(0, 3)]);
    q.cur = { w, done: false };
    document.getElementById("words-root").innerHTML = wTop(`${gr.e} <span dir="ltr">${q.round + 1} / ${q.total}</span>`) + `
        <div class="w-card">
            <div class="w-emoji w3-big">${w.e}</div>
            ${wordMeaning(w) ? `<div class="w-mean">${wordMeaning(w)}</div>` : ""}
            <div class="w-opts">${opts.map(o => `<button class="w-opt" id="wo-${o.id}" onclick="wordsAnswer('${o.id}')">${o.ar}</button>`).join("")}</div>
        </div>`;
}

// --- 👂 Quel mot entends-tu ? (et le petit test : 10 questions, 8 bonnes = réussi) ---
window.wordsHearStart = (test) => {
    const pool = wList();
    W.q = { mod: W.mod, test, round: 0, total: test ? 10 : 8, score: 0, list: shuffle([...pool]).slice(0, test ? 10 : 8) };
    wordsHearRound();
};
function wordsHearRound() {
    wordsStop();
    const q = W.q; if (q.round >= q.total) return wordsEnd(q.test ? `🏅 ${biH("الاختبار الصغير", "wTest")}` : `👂 ${biH("أيّ كلمة تسمع؟", "wHear")}`, q.score, q.total);
    const w = q.list[q.round];
    const others = shuffle(wList(q.mod).filter(x => x.id !== w.id && (q.theme ? x.grp === q.theme : (x.grp === w.grp || Math.random() < .3)))).slice(0, 3);
    const opts = shuffle([w, ...others]);
    q.cur = { w, done: false };
    const el = document.getElementById("words-root");
    el.innerHTML = wTop(`${q.test ? "🏅" : "👂"} <span dir="ltr">${q.round + 1} / ${q.total}</span>`) + `
        <div class="w-card">
            <button class="bal-listen w-bigear" onclick="wordPlay('${w.id}')">🔊 ${biH("استمع", "wListen")}</button>
            <div class="w-opts ${q.mod >= 2 ? "w-opts2" : ""}">${opts.map(o => `<button class="w-opt" id="wo-${o.id}" onclick="wordsAnswer('${o.id}')">${o.ar}</button>`).join("")}</div>
        </div>`;
    W.timers.push(setTimeout(() => wordPlay(w.id), 400));
}
window.wordsAnswer = (id) => {
    const q = W.q, c = q.cur; if (c.done) return;
    const b = document.getElementById("wo-" + id);
    if (id === c.w.id) {
        c.done = true; b.classList.add("ok");
        if (!c.miss) q.score++;
        if (!q.test) gameEvent("wordRight");
        gameSound("ok");
        const next = q.mode === "pic" ? wordsPicRound : wordsHearRound;
        if (q.mode === "pic") W.timers.push(setTimeout(() => wordPlay(c.w.id), 250));
        wordAfter(() => { q.round++; next(); }, q.mode === "pic" ? 1300 : 1100);
    } else if (q.test) {
        c.done = true; b.classList.add("bad"); document.getElementById("wo-" + c.w.id).classList.add("ok"); gameSound("no");
        const next = q.mode === "pic" ? wordsPicRound : wordsHearRound;
        wordAfter(() => { q.round++; next(); }, 1500);
    } else { c.miss = true; b.classList.add("bad"); b.disabled = true; gameSound("no"); }
};
async function wordsEnd(title, score, total) {
    wordsStop();
    const q = W.q, pass = q.test && score >= (q.mode === "dict" ? 7 : 8);   // ✍️ écrire : 7 sur 10 suffisent
    if (q.test && q.mode === "pic") {
        W.prog.themes = W.prog.themes || {};
        if (score > (W.prog.themes[q.theme] || 0)) { W.prog.themes[q.theme] = score; await wordsSave(); }
        const all = WORD_GROUPS3.every(g => (W.prog.themes[g.g] || 0) >= 8);
        gameEvent("themeTest", { pass, all });
    } else if (q.test && q.mode === "dict") {
        if (score > (W.prog.best5 || 0)) { W.prog.best5 = score; await wordsSave(); }
        gameEvent("writeTest", { pass });
    } else if (q.test && q.mode === "order") {
        if (score > (W.prog.best4 || 0)) { W.prog.best4 = score; await wordsSave(); }
        gameEvent("sentTest", { pass });
    } else if (q.test && q.mode === "sort") {
        if (score > (W.prog.best2 || 0)) { W.prog.best2 = score; await wordsSave(); }
        gameEvent("alTest", { pass });
    } else if (q.test) {
        if (score > (W.prog.best || 0)) { W.prog.best = score; await wordsSave(); }
        gameEvent("wordTest", { pass });
    }
    const el = document.getElementById("words-root");
    el.innerHTML = `<div class="games-end">
        <div class="ge-emoji">${pass ? "🏅" : score >= total * .7 ? "🌟" : "💪"}</div>
        <h2>${title}</h2>
        <p class="ge-score" dir="ltr">${score} / ${total}</p>
        ${q.test ? `<p class="ge-cap">${pass ? (q.mode === "dict" ? biH("نجحت! أنت تكتب الكلمات", "w5Pass") : q.mode === "order" ? biH("نجحت! أنت تقرأ الجمل", "s4Pass") : q.mode === "pic" ? biH("نجحت في هذا الموضوع!", "w3Pass") : q.mode === "sort" ? biH("نجحت! تعرف الشمسية والقمرية", "w2Pass") : biH("نجحت! أنت قارئ كلمات", "wPass")) : biH("تحتاج 8 من 10 — حاول مرّة أخرى", "wRetry")}</p>` : ""}
        <div class="ge-btns">
            <button class="gc-play" onclick="${q.mode === "dict" ? `w5DictStart(${!!q.test}, ${q.src || 0})` : q.mode === "order" ? `sentOrderStart(${!!q.test})` : q.mode === "spic" ? "sentPicStart()" : q.theme ? `wordsThemeGo('${q.mode === "pic" ? (q.test ? "test" : "pic") : "hear"}','${q.theme}')` : q.mode === "sort" ? `wordsSortStart(${!!q.test})` : q.test ? "wordsHearStart(true)" : q.mode === "build" ? "wordsBuildStart()" : "wordsHearStart(false)"}">🔁 ${biH("مرّة أخرى", "gAgain")}</button>
            <button class="gc-play gc-hard" onclick="wordsHome()">🏠</button>
        </div></div>`;
    if (pass || score === total) gameConfetti?.();
}

// ============================================================
//  💬 NIVEAU 2 · MODULE 4 — LES PETITES PHRASES
//  30 phrases (sons/phrases/p01.mp3 … p30.mp3) en 3 groupes :
//  A هذا / هذه + nom · B nom + adjectif · C phrases de 3 à 5 mots
//  Activités : apprendre (les mots arrivent un par un), remettre dans l'ordre,
//  choisir l'image, petit test (les 10 phrases du groupe C, 8 bien remises en ordre = badge 💬)
// ============================================================
const SENTS4 = [
    ["p01","هَذَا بَابٌ","🚪","A",{fr:"Ceci est une porte",nl:"Dit is een deur",en:"This is a door",es:"Esto es una puerta"}],
    ["p02","هَذَا قَلَمٌ","✏️","A",{fr:"Ceci est un stylo",nl:"Dit is een pen",en:"This is a pen",es:"Esto es un bolígrafo"}],
    ["p03","هَذَا كِتَابٌ","📕","A",{fr:"Ceci est un livre",nl:"Dit is een boek",en:"This is a book",es:"Esto es un libro"}],
    ["p04","هَذَا أَسَدٌ","🦁","A",{fr:"Ceci est un lion",nl:"Dit is een leeuw",en:"This is a lion",es:"Esto es un león"}],
    ["p05","هَذَا بَيْتٌ","🏠","A",{fr:"Ceci est une maison",nl:"Dit is een huis",en:"This is a house",es:"Esto es una casa"}],
    ["p06","هَذِهِ شَجَرَةٌ","🌳","A",{fr:"Ceci est un arbre",nl:"Dit is een boom",en:"This is a tree",es:"Esto es un árbol"}],
    ["p07","هَذِهِ وَرْدَةٌ","🌹","A",{fr:"Ceci est une rose",nl:"Dit is een roos",en:"This is a rose",es:"Esto es una rosa"}],
    ["p08","هَذِهِ بَقَرَةٌ","🐄","A",{fr:"Ceci est une vache",nl:"Dit is een koe",en:"This is a cow",es:"Esto es una vaca"}],
    ["p09","هَذِهِ مَدْرَسَةٌ","🏫","A",{fr:"Ceci est une école",nl:"Dit is een school",en:"This is a school",es:"Esto es una escuela"}],
    ["p10","هَذِهِ تُفَّاحَةٌ","🍎","A",{fr:"Ceci est une pomme",nl:"Dit is een appel",en:"This is an apple",es:"Esto es una manzana"}],
    ["p11","بَيْتٌ كَبِيرٌ","🏡","B",{fr:"Une grande maison",nl:"Een groot huis",en:"A big house",es:"Una casa grande"}],
    ["p12","قَلَمٌ صَغِيرٌ","🖍️","B",{fr:"Un petit stylo",nl:"Een kleine pen",en:"A small pen",es:"Un bolígrafo pequeño"}],
    ["p13","وَلَدٌ طَوِيلٌ","👦","B",{fr:"Un grand garçon",nl:"Een lange jongen",en:"A tall boy",es:"Un niño alto"}],
    ["p14","بِنْتٌ صَغِيرَةٌ","👧","B",{fr:"Une petite fille",nl:"Een klein meisje",en:"A little girl",es:"Una niña pequeña"}],
    ["p15","شَجَرَةٌ كَبِيرَةٌ","🌲","B",{fr:"Un grand arbre",nl:"Een grote boom",en:"A big tree",es:"Un árbol grande"}],
    ["p16","قَمَرٌ جَمِيلٌ","🌕","B",{fr:"Une belle lune",nl:"Een mooie maan",en:"A beautiful moon",es:"Una luna bonita"}],
    ["p17","وَرْدَةٌ حَمْرَاءُ","🥀","B",{fr:"Une rose rouge",nl:"Een rode roos",en:"A red rose",es:"Una rosa roja"}],
    ["p18","تُفَّاحَةٌ خَضْرَاءُ","🍏","B",{fr:"Une pomme verte",nl:"Een groene appel",en:"A green apple",es:"Una manzana verde"}],
    ["p19","سَمَكَةٌ صَغِيرَةٌ","🐟","B",{fr:"Un petit poisson",nl:"Een klein visje",en:"A little fish",es:"Un pez pequeño"}],
    ["p20","فِيلٌ كَبِيرٌ","🐘","B",{fr:"Un grand éléphant",nl:"Een grote olifant",en:"A big elephant",es:"Un elefante grande"}],
    ["p21","هَذَا بَيْتٌ كَبِيرٌ","🏘️","C",{fr:"Ceci est une grande maison",nl:"Dit is een groot huis",en:"This is a big house",es:"Esta es una casa grande"}],
    ["p22","هَذِهِ وَرْدَةٌ جَمِيلَةٌ","💐","C",{fr:"Ceci est une belle rose",nl:"Dit is een mooie roos",en:"This is a beautiful rose",es:"Esta es una rosa bonita"}],
    ["p23","الشَّمْسُ كَبِيرَةٌ","☀️","C",{fr:"Le soleil est grand",nl:"De zon is groot",en:"The sun is big",es:"El sol es grande"}],
    ["p24","الْقَمَرُ جَمِيلٌ","🌙","C",{fr:"La lune est belle",nl:"De maan is mooi",en:"The moon is beautiful",es:"La luna es bonita"}],
    ["p25","الْوَلَدُ فِي الْبَيْتِ","👦🏠","C",{fr:"Le garçon est dans la maison",nl:"De jongen is in het huis",en:"The boy is in the house",es:"El niño está en la casa"}],
    ["p26","الْكِتَابُ عَلَى الطَّاوِلَةِ","📚","C",{fr:"Le livre est sur la table",nl:"Het boek ligt op de tafel",en:"The book is on the table",es:"El libro está sobre la mesa"}],
    ["p27","الْقِطُّ تَحْتَ الْكُرْسِيِّ","🐈🪑","C",{fr:"Le chat est sous la chaise",nl:"De kat is onder de stoel",en:"The cat is under the chair",es:"El gato está debajo de la silla"}],
    ["p28","أُمِّي فِي الْمَطْبَخِ","👩‍🍳","C",{fr:"Ma mère est dans la cuisine",nl:"Mijn moeder is in de keuken",en:"My mother is in the kitchen",es:"Mi madre está en la cocina"}],
    ["p29","أَنَا أُحِبُّ أُمِّي وَأَبِي","❤️","C",{fr:"J'aime ma mère et mon père",nl:"Ik hou van mijn moeder en mijn vader",en:"I love my mother and my father",es:"Quiero a mi madre y a mi padre"}],
    ["p30","أَنَا أَشْرَبُ الْحَلِيبَ فِي الصَّبَاحِ","🥛","C",{fr:"Je bois du lait le matin",nl:"Ik drink 's ochtends melk",en:"I drink milk in the morning",es:"Bebo leche por la mañana"}],
].map(([id, ar, e, grp, tr]) => ({ id, ar, e, grp, tr, mod: 4 }));
const SENT_GROUPS4 = [
    { g:"A", e:"👉", ar:"هَذَا / هَذِهِ", tr:{ fr:"Ceci est… (هذا / هذه)", nl:"Dit is… (هذا / هذه)", en:"This is… (هذا / هذه)", es:"Esto es… (هذا / هذه)" } },
    { g:"B", e:"🎨", ar:"الاسم والصفة", tr:{ fr:"Le nom et son adjectif", nl:"Het naamwoord en zijn bijvoeglijk naamwoord", en:"The noun and its adjective", es:"El nombre y su adjetivo" } },
    { g:"C", e:"💬", ar:"جمل قصيرة", tr:{ fr:"Petites phrases", nl:"Korte zinnen", en:"Short sentences", es:"Frases cortas" } },
];
const sentById = id => SENTS4.find(s => s.id === id);
const sentWords = s => s.ar.split(" ");
// Le son de la phrase ; s'il n'est pas encore enregistré, la voix arabe de l'appareil la lit
function sentPlay(id) {
    if (W.audio) { try { W.audio.pause(); } catch (e) {} }
    const s = sentById(id); if (!s) return;
    const a = new Audio(`sons/phrases/${id}.mp3`); W.audio = a;
    a.onerror = () => trySpeechSynthesis(s.ar);
    try { window.boostPlayer?.(a); } catch (e) {}
    a.play().catch(() => {});
    gameEvent("listen");
}
window.sentPlay = sentPlay;

function sentHome(el) {
    const n = W.prog.learned.filter(id => sentById(id)).length;
    el.innerHTML = `
    <div class="games-head"><h2>💬 ${biH("جمل قصيرة", "s4Title")}</h2><p>${biH("من الكلمات إلى الجمل", "s4Sub")}</p></div>
    <div class="w-prog"><div class="w-prog-bar"><span style="width:${Math.round(n / SENTS4.length * 100)}%"></span></div><b dir="ltr">${n} / ${SENTS4.length}</b></div>
    <div class="games-list">
        <div class="game-card w-c1"><div class="gc-art">📖<span>هَذَا بَابٌ</span></div><h3>${biH("استمع ثمّ اقرأ", "s4Learn")}</h3><p>${biH("الكلمات تأتي واحدة بعد الأخرى", "s4LearnS")}</p><button class="gc-play" onclick="sentGrid()">▶</button></div>
        <div class="game-card w-c2"><div class="gc-art">🔀<span>بَيْتٌ ... كَبِيرٌ</span></div><h3>${biH("رتّب الكلمات", "s4Order")}</h3><p>${biH("ضع الكلمات في مكانها", "s4OrderS")}</p><button class="gc-play" onclick="sentOrderStart(false)">▶</button></div>
        <div class="game-card w-c3"><div class="gc-art">🖼️<span>؟</span></div><h3>${biH("اختر الصورة", "s4Pic")}</h3><p>${biH("اقرأ الجملة واختر الصورة", "s4PicS")}</p><button class="gc-play" onclick="sentPicStart()">▶</button></div>
        <div class="game-card w-c4"><div class="gc-art">🏅<span dir="ltr">${W.prog.best4 || 0}/10</span></div><h3>${biH("الاختبار الصغير", "wTest")}</h3><p>${biH("8 من 10 = وسام قارئ الجمل", "s4TestS")}</p><button class="gc-play" onclick="sentOrderStart(true)">▶</button></div>
    </div>`;
}

// --- 📖 Apprendre : la liste, puis chaque phrase ---
window.sentGrid = () => {
    wordsStop();
    document.getElementById("words-root").innerHTML = wTop(`📖 ${biH("استمع ثمّ اقرأ", "s4Learn")}`) + SENT_GROUPS4.map(gr => `
        <h3 class="w-grp"><span class="l-ar" dir="rtl">${gr.e} ${gr.ar}</span>${currentUILang ? `<span class="l-tr" dir="ltr">${gr.tr[currentUILang]}</span>` : ""}</h3>
        <div class="s-list">${SENTS4.filter(s => s.grp === gr.g).map(s => `
            <button class="s-tile ${W.prog.learned.includes(s.id) ? "on" : ""}" onclick="sentOpen('${s.id}')"><i>${s.e}</i><b>${s.ar}</b></button>`).join("")}</div>`).join("");
};
window.sentOpen = (id) => {
    wordsStop();
    W.mod = 4; W.idx = SENTS4.findIndex(s => s.id === id);
    const s = SENTS4[W.idx], words = sentWords(s), learned = W.prog.learned.includes(s.id);
    const mean = (currentUILang && s.tr[currentUILang]) || "";
    document.getElementById("words-root").innerHTML = wTop(`${s.e}`) + `
        <div class="w-card">
            <div class="w-emoji big">${s.e}</div>
            <div class="s-words">${words.map((w, i) => `<span class="s-word" id="sw-${i}" style="animation-delay:${i * .6}s">${w}</span>`).join("")}</div>
            ${mean ? `<div class="w-mean" style="opacity:0;animation:wIn .4s ${words.length * .6 + .2}s forwards">${mean}</div>` : ""}
            <div class="w-btns">
                <button class="bal-listen" onclick="sentRead()">🔊 ${biH("استمع", "wListen")}</button>
                <button class="gc-play ${learned ? "w-done" : ""}" onclick="sentLearned()">${learned ? "✅" : "✅ " + biH("قرأتها!", "wGotIt")}</button>
            </div>
            <div class="w-nav">
                <button class="bal-back" onclick="sentStep(1)">➡</button>
                <span dir="ltr">${W.idx + 1} / ${SENTS4.length}</span>
                <button class="bal-back" onclick="sentStep(-1)">⬅</button>
            </div>
        </div>`;
    W.timers.push(setTimeout(sentRead, words.length * 600 + 400));
};
// Écoute + chaque mot s'allume, l'un après l'autre (le doigt qui suit la lecture)
window.sentRead = () => {
    const s = SENTS4[W.idx]; if (!s) return;
    W.timers.forEach(clearTimeout); W.timers = [];
    sentPlay(s.id);
    const words = sentWords(s), step = Math.max(450, Math.min(900, 2600 / words.length));
    words.forEach((_, i) => W.timers.push(setTimeout(() => {
        document.querySelectorAll(".s-word").forEach((x, k) => x.classList.toggle("on", k === i));
    }, 250 + i * step)));
    W.timers.push(setTimeout(() => document.querySelectorAll(".s-word").forEach(x => x.classList.remove("on")), 250 + words.length * step + 400));
};
window.sentStep = (d) => sentOpen(SENTS4[(W.idx + d + SENTS4.length) % SENTS4.length].id);
window.sentLearned = async () => {
    const s = SENTS4[W.idx];
    if (!W.prog.learned.includes(s.id)) {
        W.prog.learned.push(s.id);
        gameEvent("wordLearn");
        await wordsSave();
        gameConfetti?.();
    }
    wordAfter(() => { if (W.idx < SENTS4.length - 1) sentStep(1); else sentGrid(); }, 150);
};

// --- 🔀 Remets les mots dans l'ordre (entraînement : 8 phrases ; test : les 10 phrases du groupe C) ---
window.sentOrderStart = (test) => {
    const list = test ? shuffle(SENTS4.filter(s => s.grp === "C")) : shuffle([...SENTS4]).slice(0, 8);
    W.q = { mode: "order", mod: 4, test, round: 0, total: list.length, score: 0, list };
    sentOrderRound();
};
function sentOrderRound() {
    wordsStop();
    const q = W.q;
    if (q.round >= q.total) return wordsEnd(q.test ? `🏅 ${biH("الاختبار الصغير", "wTest")}` : `🔀 ${biH("رتّب الكلمات", "s4Order")}`, q.score, q.total);
    const s = q.list[q.round], words = sentWords(s);
    let tiles = words.map((w, i) => ({ w, i }));
    do { shuffle(tiles); } while (words.length > 1 && tiles.every((t, k) => t.i === k));
    q.cur = { s, words, pos: 0, miss: false };
    document.getElementById("words-root").innerHTML = wTop(`${q.test ? "🏅" : "🔀"} <span dir="ltr">${q.round + 1} / ${q.total}</span>`) + `
        <div class="w-card">
            <div class="w-emoji big">${s.e}</div>
            <button class="bal-listen" onclick="sentPlay('${s.id}')">🔊 ${biH("استمع", "wListen")}</button>
            <div class="s-slots" dir="rtl">${words.map((_, i) => `<span class="s-slot" id="ss-${i}"></span>`).join("")}</div>
            <div class="s-pool" dir="rtl">${tiles.map((t, k) => `<button class="s-pick" id="sp-${k}" data-i="${t.i}" onclick="sentPick(${k})">${t.w}</button>`).join("")}</div>
        </div>`;
    W.timers.push(setTimeout(() => sentPlay(s.id), 400));
}
window.sentPick = (k) => {
    const q = W.q, c = q.cur, btn = document.getElementById("sp-" + k);
    if (!btn || btn.disabled) return;
    // Deux mots identiques dans la phrase : n'importe lequel des deux convient
    if (btn.textContent === c.words[c.pos]) {
        btn.disabled = true; btn.classList.add("w-used");
        const slot = document.getElementById("ss-" + c.pos); slot.textContent = btn.textContent; slot.classList.add("on");
        c.pos++;
        if (c.pos === c.words.length) {
            if (!c.miss) q.score++;
            if (!q.test) gameEvent("wordRight");
            gameSound("ok");
            document.querySelector(".s-slots").classList.add("w-win");
            W.timers.push(setTimeout(() => sentPlay(c.s.id), 200));
            wordAfter(() => { q.round++; sentOrderRound(); }, 1900);
        }
    } else { c.miss = true; btn.classList.remove("wobble"); void btn.offsetWidth; btn.classList.add("wobble"); gameSound("no"); }
};

// --- 🖼️ Lis la phrase et choisis l'image (8 phrases) ---
window.sentPicStart = () => {
    W.q = { mode: "spic", mod: 4, test: false, round: 0, total: 8, score: 0, list: shuffle([...SENTS4]).slice(0, 8) };
    sentPicRound();
};
function sentPicRound() {
    wordsStop();
    const q = W.q;
    if (q.round >= q.total) return wordsEnd(`🖼️ ${biH("اختر الصورة", "s4Pic")}`, q.score, q.total);
    const s = q.list[q.round], seen = new Set([s.e]), others = [];
    for (const x of shuffle(SENTS4.filter(x => x.id !== s.id))) { if (!seen.has(x.e)) { seen.add(x.e); others.push(x); } if (others.length === 3) break; }
    const opts = shuffle([s, ...others]);
    q.cur = { s, done: false, miss: false };
    document.getElementById("words-root").innerHTML = wTop(`🖼️ <span dir="ltr">${q.round + 1} / ${q.total}</span>`) + `
        <div class="w-card">
            <div class="w-word w-word-now s-big">${s.ar}</div>
            <button class="bal-listen" onclick="sentPlay('${s.id}')">🔊 ${biH("استمع", "wListen")}</button>
            <div class="s-pics">${opts.map(o => `<button class="s-pic" id="spc-${o.id}" onclick="sentPicAnswer('${o.id}')">${o.e}</button>`).join("")}</div>
        </div>`;
}
window.sentPicAnswer = (id) => {
    const q = W.q, c = q.cur; if (c.done) return;
    const b = document.getElementById("spc-" + id);
    if (id === c.s.id) {
        c.done = true; b.classList.add("ok");
        if (!c.miss) q.score++;
        gameEvent("wordRight"); gameSound("ok");
        W.timers.push(setTimeout(() => sentPlay(c.s.id), 250));
        wordAfter(() => { q.round++; sentPicRound(); }, 1300);
    } else { c.miss = true; b.classList.add("bad"); b.disabled = true; gameSound("no"); }
};

Object.assign(DYNAMIC_I18N, {
    s4Title:  { fr:"Les petites phrases", nl:"Korte zinnen", en:"Short sentences", es:"Frases cortas" },
    s4Sub:    { fr:"Des mots aux phrases", nl:"Van woorden naar zinnen", en:"From words to sentences", es:"De las palabras a las frases" },
    s4Learn:  { fr:"Écoute, puis lis", nl:"Luister en lees dan", en:"Listen, then read", es:"Escucha y luego lee" },
    s4LearnS: { fr:"Les mots arrivent l'un après l'autre", nl:"De woorden komen een voor een", en:"The words come one by one", es:"Las palabras llegan una a una" },
    s4Order:  { fr:"Remets les mots dans l'ordre", nl:"Zet de woorden in de juiste volgorde", en:"Put the words in order", es:"Ordena las palabras" },
    s4OrderS: { fr:"Mets chaque mot à sa place", nl:"Zet elk woord op zijn plaats", en:"Put each word in its place", es:"Pon cada palabra en su sitio" },
    s4Pic:    { fr:"Choisis l'image", nl:"Kies de afbeelding", en:"Pick the picture", es:"Elige la imagen" },
    s4PicS:   { fr:"Lis la phrase et choisis l'image", nl:"Lees de zin en kies de afbeelding", en:"Read the sentence and pick the picture", es:"Lee la frase y elige la imagen" },
    s4TestS:  { fr:"8 sur 10 = badge Lecteur de phrases", nl:"8 op 10 = badge Zinnenlezer", en:"8 out of 10 = Sentence reader badge", es:"8 de 10 = insignia Lector de frases" },
    s4Pass:   { fr:"Réussi ! Tu lis des phrases", nl:"Gelukt! Je leest zinnen", en:"Passed! You read sentences", es:"¡Aprobado! Lees frases" },
    lvlSents: { fr:"phrases lues", nl:"zinnen gelezen", en:"sentences read", es:"frases leídas" },
});

// ============================================================
//  ✍️ NIVEAU 2 · MODULE 5 — ÉCRIRE
//  Les mots des modules 1 et 3 (110 mots, mêmes sons sons/mots/…)
//  Activités : dictée avec un clavier arabe simplifié (les lettres du mot + des lettres
//  qui leur ressemblent), tracé de mots entiers, petit test (10 mots, 7 bien écrits = badge ✍️)
// ============================================================
const WORDS5 = [...WORDS1, ...WORDS3];
const W5_STRIP = t => t.replace(/[\u064B-\u0652\u0670\u0640\u200D]/g, "");
const W5_ALPHA = "ءآأإابتةثجحخدذرزسشصضطظعغفقكلمنهوي";
// Lettres faciles à confondre : elles servent de « pièges » sur le clavier
const W5_TWINS = { "ب":"تثن", "ت":"بثن", "ث":"بت", "ن":"بتي", "ي":"نب", "ج":"حخ", "ح":"جخ", "خ":"جح", "د":"ذر", "ذ":"دز",
    "ر":"زد", "ز":"رذ", "س":"شص", "ش":"سث", "ص":"ضس", "ض":"صظ", "ط":"ظت", "ظ":"طض", "ع":"غء", "غ":"عف", "ف":"قغ", "ق":"فك",
    "ك":"قل", "ل":"كا", "م":"نه", "ه":"ةم", "ة":"هت", "و":"ر", "ا":"لأ", "أ":"اإ", "إ":"أا", "آ":"اأ", "ء":"أع" };
function w5Keys(word) {
    const letters = [...new Set([...W5_STRIP(word)])];
    const pool = new Set(letters);
    letters.forEach(l => [...(W5_TWINS[l] || "")].forEach(t => { if (pool.size < Math.max(10, letters.length + 4)) pool.add(t); }));
    const rest = shuffle([...W5_ALPHA].filter(c => !pool.has(c) && !"ءآإ".includes(c)));
    while (pool.size < Math.max(10, letters.length + 4) && rest.length) pool.add(rest.pop());
    return [...pool].sort((a, b) => W5_ALPHA.indexOf(a) - W5_ALPHA.indexOf(b));
}

function writeHome(el) {
    const n = (W.prog.written || []).length;
    el.innerHTML = `
    <div class="games-head"><h2>✍️ ${biH("أكتب", "w5Title")}</h2><p>${biH("أسمع الكلمة وأكتبها", "w5Sub")}</p></div>
    <div class="w-prog"><div class="w-prog-bar"><span style="width:${Math.round(n / WORDS5.length * 100)}%"></span></div><b dir="ltr">${n} / ${WORDS5.length}</b></div>
    <div class="games-list">
        <div class="game-card w-c1"><div class="gc-art">⌨️<span>بَاب</span></div><h3>${biH("الإملاء", "w5Dict")}</h3><p>${biH("أسمع الكلمة وأكتبها بالحروف", "w5DictS")}</p>
            <div class="gc-levels"><button class="gc-play" onclick="w5DictStart(false, 1)">🧩 ${biH("كلمات قصيرة", "w5Short")}</button><button class="gc-play gc-hard" onclick="w5DictStart(false, 3)">🎨 ${biH("المواضيع", "w5Themes")}</button></div></div>
        <div class="game-card w-c2"><div class="gc-art">✏️<span>قَلَم</span></div><h3>${biH("أتتبّع الكلمة", "w5Trace")}</h3><p>${biH("أكتب الكلمة كلّها بإصبعي", "w5TraceS")}</p><button class="gc-play" onclick="w5TraceOpen(0)">▶</button></div>
        <div class="game-card w-c4"><div class="gc-art">🏅<span dir="ltr">${W.prog.best5 || 0}/10</span></div><h3>${biH("الاختبار الصغير", "wTest")}</h3><p>${biH("7 من 10 = وسام الكاتب الصغير", "w5TestS")}</p><button class="gc-play" onclick="w5DictStart(true)">▶</button></div>
    </div>`;
}

// --- ⌨️ Dictée ---
window.w5DictStart = (test, mod) => {
    const src = test ? WORDS5 : mod === 3 ? WORDS3 : WORDS1;
    W.q = { mode: "dict", mod: 5, test, src: mod || 0, round: 0, total: test ? 10 : 8, score: 0, list: shuffle([...src]).slice(0, test ? 10 : 8) };
    w5DictRound();
};
function w5DictRound() {
    wordsStop();
    const q = W.q;
    if (q.round >= q.total) return wordsEnd(q.test ? `🏅 ${biH("الاختبار الصغير", "wTest")}` : `⌨️ ${biH("الإملاء", "w5Dict")}`, q.score, q.total);
    const w = q.list[q.round], target = W5_STRIP(w.ar);
    q.cur = { w, target, typed: "", tries: 0, hint: false, done: false };
    document.getElementById("words-root").innerHTML = wTop(`${q.test ? "🏅" : "⌨️"} <span dir="ltr">${q.round + 1} / ${q.total}</span>`) + `
        <div class="w-card">
            <div class="w-emoji big">${w.e}</div>
            <button class="bal-listen" onclick="wordPlay('${w.id}')">🔊 ${biH("استمع", "wListen")}</button>
            <div class="w5-box" id="w5-box"><span id="w5-typed" class="w5-typed"></span><span class="w5-caret"></span></div>
            <div class="w5-dots" id="w5-dots">${[...target].map(() => "<i></i>").join("")}</div>
            <div class="w5-msg" id="w5-msg"></div>
            <div class="w5-keys" dir="rtl">${w5Keys(w.ar).map(k => `<button class="w5-key" data-k="${k}" onclick="w5Type('${k}')">${k}</button>`).join("")}</div>
            <div class="w5-actions">
                <button class="w5-key w5-del" onclick="w5Del()" aria-label="effacer">⌫</button>
                ${q.test ? "" : `<button class="hk-btn" onclick="w5Hint()">💡 ${biH("مساعدة", "w5Hint")}</button>`}
                <button class="gc-play" id="w5-check" onclick="w5Check()">✔️ ${biH("تحقّق", "w5Check")}</button>
            </div>
        </div>`;
    W.timers.push(setTimeout(() => wordPlay(w.id), 400));
}
function w5Show() {
    const c = W.q.cur;
    document.getElementById("w5-typed").textContent = c.typed;
    document.querySelectorAll("#w5-dots i").forEach((d, i) => d.classList.toggle("on", i < [...c.typed].length));
    document.getElementById("w5-msg").innerHTML = "";
    document.getElementById("w5-box").classList.remove("bad");
    document.querySelectorAll(".w5-key.hint").forEach(k => k.classList.remove("hint"));
}
window.w5Type = (k) => {
    const c = W.q?.cur; if (!c || c.done) return;
    if ([...c.typed].length >= [...c.target].length + 2) return;
    c.typed += k; w5Show();
};
window.w5Del = () => { const c = W.q?.cur; if (!c || c.done) return; c.typed = [...c.typed].slice(0, -1).join(""); w5Show(); };
// 💡 La lettre suivante s'allume sur le clavier (après avoir effacé ce qui est faux)
window.w5Hint = () => {
    const c = W.q?.cur; if (!c || c.done) return;
    const t = [...c.target], ty = [...c.typed];
    let ok = 0; while (ok < ty.length && ty[ok] === t[ok]) ok++;
    c.typed = ty.slice(0, ok).join(""); w5Show();
    c.hint = true;
    if (ok < t.length) document.querySelector(`.w5-key[data-k="${t[ok]}"]`)?.classList.add("hint");
};
window.w5Check = () => {
    const q = W.q, c = q.cur; if (!c || c.done) return;
    if (!c.typed) return;
    c.tries++;
    const right = c.typed === c.target;
    const msg = document.getElementById("w5-msg");
    if (right) {
        c.done = true;
        if (q.test ? c.tries === 1 : !c.hint && c.tries <= 2) q.score++;
        W.prog.written = W.prog.written || [];
        if (!W.prog.written.includes(c.w.id)) { W.prog.written.push(c.w.id); wordsSave(); }
        if (!q.test) gameEvent("wordRight");
        gameSound("ok");
        document.getElementById("w5-box").classList.add("ok");
        msg.innerHTML = `<span class="w5-good">🌟 ${biH("أحسنت!", "w5Good")}</span> <b class="w5-full">${c.w.ar}</b>`;
        W.timers.push(setTimeout(() => wordPlay(c.w.id), 250));
        wordAfter(() => { q.round++; w5DictRound(); }, 2000);
        return;
    }
    gameSound("no");
    document.getElementById("w5-box").classList.add("bad");
    // On montre où est l'erreur : les lettres justes en vert, la première fausse en rouge
    const t = [...c.target], ty = [...c.typed];
    let ok = 0; while (ok < ty.length && ty[ok] === t[ok]) ok++;
    if (q.test || c.tries >= 3) {
        c.done = true;
        msg.innerHTML = `<span class="w5-bad">${biH("الكلمة الصحيحة", "w5Answer")}</span> <b class="w5-full">${c.w.ar}</b>`;
        W.timers.push(setTimeout(() => wordPlay(c.w.id), 250));
        wordAfter(() => { q.round++; w5DictRound(); }, 2600);
    } else {
        msg.innerHTML = `<span class="w5-bad">${biH("حاول مرّة أخرى", "w5Again")}</span> <span class="w5-diff"><b>${ty.slice(0, ok).join("")}</b><s>${ty.slice(ok).join("")}</s></span>`;
    }
};

// --- ✏️ Tracer des mots entiers ---
const W5_TRACE = WORDS1;
window.w5TraceOpen = (i) => {
    wordsStop();
    W.idx = (i + W5_TRACE.length) % W5_TRACE.length;
    const w = W5_TRACE[W.idx];
    document.getElementById("words-root").innerHTML = wTop(`✏️ ${biH("أتتبّع الكلمة", "w5Trace")}`) + `
        <div class="w-card">
            <div class="w-btns"><span class="w-emoji">${w.e}</span><button class="bal-listen" onclick="wordPlay('${w.id}')">🔊 ${biH("استمع", "wListen")}</button></div>
            <div class="w5-trace"><canvas id="w5-canvas" width="900" height="420"></canvas></div>
            <div class="w-btns">
                <button class="hk-btn" onclick="w5TraceClear()">🗑️ ${biH("امسح", "w5Clear")}</button>
                <button class="gc-play" onclick="w5TraceDone()">✅ ${biH("كتبتها!", "w5Wrote")}</button>
            </div>
            <div class="w-nav">
                <button class="bal-back" onclick="w5TraceOpen(W.idx + 1)">➡</button>
                <span dir="ltr">${W.idx + 1} / ${W5_TRACE.length}</span>
                <button class="bal-back" onclick="w5TraceOpen(W.idx - 1)">⬅</button>
            </div>
        </div>`;
    w5TraceSetup(w);
    W.timers.push(setTimeout(() => wordPlay(w.id), 300));
};
function w5TraceGuide(ctx, w) {
    const cv = ctx.canvas;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
    // Lignes du cahier
    ctx.strokeStyle = "#E6E1F7"; ctx.lineWidth = 3;
    [150, 300].forEach(y => { ctx.beginPath(); ctx.moveTo(30, y); ctx.lineTo(cv.width - 30, y); ctx.stroke(); });
    // Le mot-guide en gris très clair (sans les voyelles, pour suivre les lettres)
    ctx.fillStyle = "#D9D4EC"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.direction = "rtl";
    let size = 260; ctx.font = `700 ${size}px 'Noto Naskh Arabic', serif`;
    while (ctx.measureText(W5_STRIP(w.ar)).width > cv.width - 80 && size > 120) { size -= 10; ctx.font = `700 ${size}px 'Noto Naskh Arabic', serif`; }
    ctx.fillText(W5_STRIP(w.ar), cv.width / 2, 300);
}
function w5TraceSetup(w) {
    const cv = document.getElementById("w5-canvas"); if (!cv) return;
    const ctx = cv.getContext("2d");
    const draw = () => w5TraceGuide(ctx, w);
    draw(); document.fonts?.ready?.then(draw);
    let down = false, last = null, ink = 0;
    const pos = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; };
    cv.onpointerdown = e => { down = true; last = pos(e); cv.setPointerCapture?.(e.pointerId); };
    cv.onpointermove = e => {
        if (!down) return;
        const p = pos(e);
        ctx.strokeStyle = "#3D348B"; ctx.lineWidth = 16; ctx.lineCap = "round"; ctx.lineJoin = "round";
        ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
        ink += Math.hypot(p.x - last.x, p.y - last.y); last = p;
    };
    cv.onpointerup = cv.onpointercancel = () => { down = false; };
    W.trace = { draw, ink: () => ink, reset: () => { ink = 0; } };
}
window.w5TraceClear = () => { W.trace?.draw(); W.trace?.reset(); };
window.w5TraceDone = () => {
    if (!W.trace || W.trace.ink() < 150) { gameSound("no"); return; }
    gameEvent("wordRight"); gameSound("ok"); gameConfetti?.();
    wordAfter(() => w5TraceOpen(W.idx + 1), 900);
};

Object.assign(DYNAMIC_I18N, {
    w5Title:  { fr:"Écrire", nl:"Schrijven", en:"Writing", es:"Escribir" },
    w5Sub:    { fr:"J'entends le mot et je l'écris", nl:"Ik hoor het woord en schrijf het", en:"I hear the word and write it", es:"Oigo la palabra y la escribo" },
    w5Dict:   { fr:"La dictée", nl:"Het dictee", en:"Dictation", es:"El dictado" },
    w5DictS:  { fr:"Écoute le mot et écris-le avec les lettres", nl:"Luister naar het woord en schrijf het met de letters", en:"Listen to the word and write it with the letters", es:"Escucha la palabra y escríbela con las letras" },
    w5Short:  { fr:"Mots courts", nl:"Korte woorden", en:"Short words", es:"Palabras cortas" },
    w5Themes: { fr:"Les thèmes", nl:"De thema's", en:"The themes", es:"Los temas" },
    w5Trace:  { fr:"Je trace le mot", nl:"Ik schrijf het woord na", en:"I trace the word", es:"Trazo la palabra" },
    w5TraceS: { fr:"J'écris tout le mot avec mon doigt", nl:"Ik schrijf het hele woord met mijn vinger", en:"I write the whole word with my finger", es:"Escribo toda la palabra con el dedo" },
    w5TestS:  { fr:"7 sur 10 = badge Petit écrivain", nl:"7 op 10 = badge Kleine schrijver", en:"7 out of 10 = Little writer badge", es:"7 de 10 = insignia Pequeño escritor" },
    w5Hint:   { fr:"Aide", nl:"Hulp", en:"Help", es:"Ayuda" },
    w5Check:  { fr:"Vérifier", nl:"Controleren", en:"Check", es:"Comprobar" },
    w5Good:   { fr:"Bravo !", nl:"Goed zo!", en:"Well done!", es:"¡Muy bien!" },
    w5Again:  { fr:"Essaie encore", nl:"Probeer opnieuw", en:"Try again", es:"Inténtalo otra vez" },
    w5Answer: { fr:"Le bon mot", nl:"Het juiste woord", en:"The right word", es:"La palabra correcta" },
    w5Clear:  { fr:"Effacer", nl:"Wissen", en:"Clear", es:"Borrar" },
    w5Wrote:  { fr:"Je l'ai écrit !", nl:"Ik heb het geschreven!", en:"I wrote it!", es:"¡La escribí!" },
    w5Pass:   { fr:"Réussi ! Tu sais écrire des mots", nl:"Gelukt! Je kunt woorden schrijven", en:"Passed! You can write words", es:"¡Aprobado! Sabes escribir palabras" },
    lvlWrite: { fr:"mots écrits", nl:"woorden geschreven", en:"words written", es:"palabras escritas" },
});

Object.assign(DYNAMIC_I18N, {
    wTitle:  { fr:"Lire des mots", nl:"Woorden lezen", en:"Reading words", es:"Leer palabras" },
    wSub:    { fr:"Des lettres aux mots", nl:"Van letters naar woorden", en:"From letters to words", es:"De las letras a las palabras" },
    wLearn:  { fr:"Apprendre les mots", nl:"Woorden leren", en:"Learn the words", es:"Aprender las palabras" },
    wLearnS: { fr:"Regarde les lettres s'assembler et écoute", nl:"Kijk hoe de letters samenkomen en luister", en:"Watch the letters join and listen", es:"Mira cómo se unen las letras y escucha" },
    wBuild:  { fr:"Construis le mot", nl:"Bouw het woord", en:"Build the word", es:"Construye la palabra" },
    wBuildS: { fr:"Mets les lettres à leur place", nl:"Zet de letters op hun plaats", en:"Put the letters in place", es:"Pon las letras en su sitio" },
    wHear:   { fr:"Quel mot entends-tu ?", nl:"Welk woord hoor je?", en:"Which word do you hear?", es:"¿Qué palabra oyes?" },
    wHearS:  { fr:"Écoute et choisis le bon mot", nl:"Luister en kies het juiste woord", en:"Listen and pick the right word", es:"Escucha y elige la palabra correcta" },
    wTest:   { fr:"Le petit test", nl:"De kleine test", en:"The little test", es:"La pequeña prueba" },
    wTestS:  { fr:"8 sur 10 = badge Lecteur de mots", nl:"8 op 10 = badge Woordenlezer", en:"8 out of 10 = Word reader badge", es:"8 de 10 = insignia Lector de palabras" },
    wListen: { fr:"Écouter", nl:"Luisteren", en:"Listen", es:"Escuchar" },
    wGotIt:  { fr:"Je l'ai lu !", nl:"Ik heb het gelezen!", en:"I read it!", es:"¡Lo he leído!" },
    wPass:   { fr:"Réussi ! Tu es un lecteur de mots", nl:"Gelukt! Je bent een woordenlezer", en:"Passed! You're a word reader", es:"¡Aprobado! Eres un lector de palabras" },
    w2Title: { fr:"Les règles de lecture", nl:"De leesregels", en:"Reading rules", es:"Reglas de lectura" },
    w2Sub:   { fr:"ال solaire et lunaire, ة, ء, ى", nl:"Zon- en maan-ال, ة, ء, ى", en:"Sun and moon ال, ة, ء, ى", es:"ال solar y lunar, ة, ء, ى" },
    w2LearnS:{ fr:"Découvre la règle dans chaque mot", nl:"Ontdek de regel in elk woord", en:"Discover the rule in each word", es:"Descubre la regla en cada palabra" },
    w2TestS: { fr:"8 sur 10 = badge Soleil et lune", nl:"8 op 10 = badge Zon en maan", en:"8 out of 10 = Sun and moon badge", es:"8 de 10 = insignia Sol y luna" },
    w2Pass:  { fr:"Réussi ! Tu reconnais le soleil et la lune", nl:"Gelukt! Je herkent zon en maan", en:"Passed! You know sun and moon", es:"¡Aprobado! Reconoces sol y luna" },
    wSort:   { fr:"Solaire ou lunaire ?", nl:"Zon of maan?", en:"Sun or moon?", es:"¿Solar o lunar?" },
    wSortS:  { fr:"Écoute : entends-tu le ل ?", nl:"Luister: hoor je de ل?", en:"Listen: do you hear the ل?", es:"Escucha: ¿oyes la ل?" },
    wSortQ:  { fr:"Entends-tu le ل ?", nl:"Hoor je de ل?", en:"Do you hear the ل?", es:"¿Oyes la ل?" },
    wSun:    { fr:"Solaire", nl:"Zon", en:"Sun", es:"Solar" },
    wSunS:   { fr:"Je n'entends pas le ل", nl:"Ik hoor de ل niet", en:"I don't hear the ل", es:"No oigo la ل" },
    wMoonW:  { fr:"Lunaire", nl:"Maan", en:"Moon", es:"Lunar" },
    wMoonS:  { fr:"J'entends le ل", nl:"Ik hoor de ل", en:"I hear the ل", es:"Oigo la ل" },
    rSun:    { fr:"ل solaire : on ne lit pas le ل", nl:"Zon-ل: de ل lees je niet", en:"Sun ل: the ل is not read", es:"ل solar: la ل no se lee" },
    rMoon:   { fr:"ل lunaire : on lit le ل", nl:"Maan-ل: de ل lees je wel", en:"Moon ل: the ل is read", es:"ل lunar: la ل se lee" },
    rTa:     { fr:"Le ة à la fin du mot", nl:"De ة aan het einde van het woord", en:"The ة at the end of the word", es:"La ة al final de la palabra" },
    rHamza:  { fr:"Le ء sur la ligne", nl:"De ء op de lijn", en:"The ء on the line", es:"La ء sobre la línea" },
    rAlif:   { fr:"Le ى se lit comme un alif", nl:"De ى lees je als een alif", en:"The ى is read like an alif", es:"La ى se lee como un alif" },
    w3Title: { fr:"Vocabulaire par thèmes", nl:"Woordenschat per thema", en:"Vocabulary by theme", es:"Vocabulario por temas" },
    w3Sub:   { fr:"7 thèmes, 10 mots par thème", nl:"7 thema's, 10 woorden per thema", en:"7 themes, 10 words each", es:"7 temas, 10 palabras cada uno" },
    w3LearnS:{ fr:"Un mot, une image, un son", nl:"Een woord, een beeld, een klank", en:"A word, a picture, a sound", es:"Una palabra, una imagen, un sonido" },
    wPic:    { fr:"L'image et le mot", nl:"Het beeld en het woord", en:"Picture and word", es:"La imagen y la palabra" },
    wPicS:   { fr:"Regarde l'image et choisis le mot", nl:"Kijk naar het beeld en kies het woord", en:"Look at the picture and pick the word", es:"Mira la imagen y elige la palabra" },
    w3Test:  { fr:"Le test de chaque thème", nl:"De test van elk thema", en:"Each theme's test", es:"La prueba de cada tema" },
    w3TestS: { fr:"8 sur 10 par thème", nl:"8 op 10 per thema", en:"8 out of 10 per theme", es:"8 de 10 por tema" },
    w3Pick:  { fr:"Choisis un thème", nl:"Kies een thema", en:"Pick a theme", es:"Elige un tema" },
    w3Pass:  { fr:"Réussi ! Tu connais ce thème", nl:"Gelukt! Je kent dit thema", en:"Passed! You know this theme", es:"¡Aprobado! Conoces este tema" },
    lvlThemes:{ fr:"mots des thèmes", nl:"woorden van de thema's", en:"theme words", es:"palabras de los temas" },
    gAgain:  { fr:"Encore", nl:"Nog eens", en:"Again", es:"Otra vez" },
    wRetry:  { fr:"Il faut 8 sur 10, essaie encore", nl:"Je hebt 8 op 10 nodig, probeer opnieuw", en:"You need 8 out of 10, try again", es:"Necesitas 8 de 10, inténtalo otra vez" },
});


// ============================================================
//  🎚️ DEUX NIVEAUX DANS LE MENU ÉLÈVE
//  Niveau 1 « Les lettres » : lettres, voyelles, quiz, jeux, tracé, vocabulaire
//  Niveau 2 « Les mots »    : lire des mots (module 1), règles de lecture (module 2)
//  Partagés : exercices du professeur et Coran. Chaque niveau a sa propre barre de progression.
// ============================================================
const LEVEL_TABS = { 1: ["learn", "harakat", "quiz", "games", "trace", "vocab"], 2: ["words", "rules", "themes", "sentences", "write"] };
const SHARED_TABS = ["exercises", "quran"];
let _menuLevel = 1;
const levelKey = () => `hourouf_level_${currentUser || "x"}`;
function tabLevelOf(name) { return LEVEL_TABS[2].includes(name) ? 2 : LEVEL_TABS[1].includes(name) ? 1 : 0; }

function renderLevelSwitch() {
    const menu = document.getElementById("screen-menu"); if (!menu) return;
    let sw = document.getElementById("lvl-switch");
    if (!sw) {
        sw = document.createElement("div"); sw.id = "lvl-switch"; sw.className = "lvl-switch";
        menu.querySelector(".progress-section")?.before(sw);
        const p2 = document.createElement("div"); p2.id = "lvl2-progress"; p2.className = "progress-section lvl2-progress hidden";
        menu.querySelector(".progress-section")?.after(p2);
    }
    sw.innerHTML = `
        <button id="lvl-btn-1" class="lvl-btn lvl-1 ${_menuLevel === 1 ? "on" : ""}" onclick="setMenuLevel(1)">
            <span class="lvl-num">1</span><span class="lvl-txt">${bi2("الحروف", "lvl1")}</span></button>
        <button id="lvl-btn-2" class="lvl-btn lvl-2 ${_menuLevel === 2 ? "on" : ""}" onclick="setMenuLevel(2)">
            <span class="lvl-num">2</span><span class="lvl-txt">${bi2("الكلمات", "lvl2")}</span></button>`;
}
function applyMenuLevel() {
    const menu = document.getElementById("screen-menu"); if (!menu) return;
    renderLevelSwitch();
    menu.classList.toggle("menu-lvl2", _menuLevel === 2);
    document.querySelectorAll("#screen-menu .tab-btn").forEach(b => {
        const name = b.id.replace("tab-btn-", ""), lv = tabLevelOf(name);
        b.classList.toggle("lvl-off", lv !== 0 && lv !== _menuLevel);
    });
    menu.querySelector(".progress-section:not(.lvl2-progress)")?.classList.toggle("hidden", _menuLevel === 2);
    document.getElementById("lvl2-progress")?.classList.toggle("hidden", _menuLevel !== 2);
    if (_menuLevel === 2) updateLevel2Progress();
}
window.setMenuLevel = (n) => {
    if (n === _menuLevel && document.querySelector("#screen-menu .tab-btn.active:not(.lvl-off)")) return;
    _menuLevel = n;
    try { localStorage.setItem(levelKey(), String(n)); } catch (e) {}
    applyMenuLevel();
    const first = document.querySelector(`#screen-menu .tab-btn:not(.lvl-off)[id="tab-btn-${LEVEL_TABS[n][0]}"]`)
        || [...document.querySelectorAll("#screen-menu .tab-btn:not(.lvl-off)")].find(b => b.offsetParent !== null);
    if (first) first.click();
};
async function updateLevel2Progress() {
    const box = document.getElementById("lvl2-progress"); if (!box || _menuLevel !== 2 || !currentUser) return;
    let p = W.prog;
    try { const d = await getStudentData(currentUser); p = Object.assign({ learned: [], best: 0, best2: 0, best4: 0, best5: 0, written: [], themes: {} }, d.words || {}); } catch (e) {}
    const n3 = p.learned.filter(id => WORDS3.some(w => w.id === id)).length, th3 = Object.values(p.themes || {}).filter(v => v >= 8).length;
    const n1 = p.learned.filter(id => WORDS1.some(w => w.id === id)).length, n2 = p.learned.filter(id => WORDS2.some(w => w.id === id)).length;
    const card = (emoji, n, tot, ar, key, best) => `<div class="lvl2-card">
        <div class="lvl2-top"><span class="lvl2-emoji">${emoji}</span><b dir="ltr">${n} / ${tot}</b></div>
        <div class="lvl2-bar"><span style="width:${Math.round(n / tot * 100)}%"></span></div>
        <div class="lvl2-lab">${bi2(ar, key)}</div>
        <div class="lvl2-best" dir="ltr">🏅 ${best}</div></div>`;
    box.innerHTML = `<div class="lvl2-cards">
        ${card("🧩", n1, WORDS1.length, "كلمة قرأتها", "lvlWords", `${p.best || 0} / 10`)}
        ${card("☀️🌙", n2, WORDS2.length, "كلمة بقواعدها", "lvlRules", `${p.best2 || 0} / 10`)}
        ${card("🎨", n3, WORDS3.length, "كلمة من المواضيع", "lvlThemes", `${th3} / 7`)}
        ${card("💬", p.learned.filter(id => sentById(id)).length, SENTS4.length, "جملة قرأتها", "lvlSents", `${p.best4 || 0} / 10`)}
        ${card("✍️", (p.written || []).length, WORDS5.length, "كلمة كتبتها", "lvlWrite", `${p.best5 || 0} / 10`)}</div>`;
}
window.wordsTab = (m, btn) => { W.mod = m; window.switchTab("words", btn); };
// Ouvrir un onglet de l'autre niveau (visite guidée, raccourci) bascule le niveau automatiquement
const _switchTabLvl = window.switchTab;
window.switchTab = (name, btn) => {
    const lv = tabLevelOf(/tab-btn-(rules|themes|sentences|write)/.test(btn?.id || "") ? btn.id.replace("tab-btn-", "") : name);
    if (lv && lv !== _menuLevel && currentRole === "student") { _menuLevel = lv; try { localStorage.setItem(levelKey(), String(lv)); } catch (e) {} applyMenuLevel(); }
    _switchTabLvl(name, btn);
};
// À chaque ouverture du menu élève : on reprend le niveau où l'enfant était
const _showMenuLvl = window.showMenu;
window.showMenu = async () => {
    await _showMenuLvl();
    if (currentRole !== "student") return;
    let saved = 1; try { saved = Number(localStorage.getItem(levelKey())) || 1; } catch (e) {}
    const changed = saved !== _menuLevel; _menuLevel = saved;
    applyMenuLevel();
    if (changed || document.querySelector("#screen-menu .tab-btn.active.lvl-off")) window.setMenuLevel(_menuLevel);
};
Object.assign(DYNAMIC_I18N, {
    lvl1:      { fr:"Niveau 1 · Les lettres", nl:"Niveau 1 · De letters", en:"Level 1 · Letters", es:"Nivel 1 · Las letras" },
    lvl2:      { fr:"Niveau 2 · Les mots", nl:"Niveau 2 · De woorden", en:"Level 2 · Words", es:"Nivel 2 · Las palabras" },
    lvlWords:  { fr:"mots lus", nl:"woorden gelezen", en:"words read", es:"palabras leídas" },
    lvlRules:  { fr:"mots avec leur règle", nl:"woorden met hun regel", en:"words with their rule", es:"palabras con su regla" },
});


// ============================================================
//  🎚️ NIVEAU DE L'ÉLÈVE (fixé par le professeur, le directeur ou le parent)
//  eleves/<id>.niveau = 1 (par défaut) ou 2
//  · Niveau 1 : le niveau 2 est verrouillé 🔒
//  · Niveau 2 : ouvre directement le niveau 2 ; il peut réviser le niveau 1, mais sans gagner d'étoiles
//    (sauf exercices du professeur et Coran, communs aux deux niveaux)
// ============================================================
let _studentLevel = 1;
const studentLevel = () => (isDemoMode ? 2 : _studentLevel);
function levelRevisionNoStars(type) {
    if (currentRole !== "student" || studentLevel() !== 2 || _menuLevel !== 1) return false;
    if (type === "exercise") return false;
    const inLetter = document.getElementById("screen-letter")?.classList.contains("active");
    const act = document.querySelector("#screen-menu .tab-btn.active")?.id || "";
    if (!inLetter && /quran|exercises/.test(act)) return false;
    return true;
}
let _revHintAt = 0;
function levelRevisionHint() {
    if (Date.now() - _revHintAt < 60000) return; _revHintAt = Date.now();
    gameToast(`🔁 ${bi("مراجعة: النجوم في المستوى الثاني", "lvlRevToast")}`);
}
function levelPillHtml(id, data) {
    const n = data?.niveau === 2 ? 2 : 1;
    return ` <button class="lvl-pill lvl-pill-${n}" onclick="setStudentLevel('${id}', ${n === 2 ? 1 : 2}, this)" title="${bi("غيّر المستوى", "lvlChange")}">${n === 2 ? "2" : "1"} · ${bi(n === 2 ? "الكلمات" : "الحروف", n === 2 ? "lvl2" : "lvl1")}</button>`;
}
window.setStudentLevel = async (id, n, btn) => {
    const msg = n === 2 ? bi("فتح المستوى الثاني لهذا التلميذ؟", "lvlAskOpen") : bi("إرجاع هذا التلميذ إلى المستوى الأول؟", "lvlAskBack");
    if (!confirm(msg)) return;
    try {
        await setDoc(doc(db, "eleves", id), { niveau: n }, { merge: true });
        if (btn) btn.outerHTML = levelPillHtml(id, { niveau: n });
    } catch (e) { alert("❌ " + e.message); }
};
// Au chargement du menu élève : on lit son niveau, on verrouille ou on ouvre
const _showMenuStu = window.showMenu;
window.showMenu = async () => {
    if (currentRole === "student" && !isDemoMode) {
        try { const d = await getStudentData(currentUser); _studentLevel = d.niveau === 2 ? 2 : 1; } catch (e) {}
        // première ouverture de la session : on ouvre le niveau de l'élève
        if (!window._lvlOpened) { window._lvlOpened = currentUser; try { localStorage.setItem(levelKey(), String(_studentLevel)); } catch (e) {} }
        if (_studentLevel === 1) { try { localStorage.setItem(levelKey(), "1"); } catch (e) {} }
    }
    await _showMenuStu();
};
const _setMenuLevelBase = window.setMenuLevel;
window.setMenuLevel = (n) => {
    if (n === 2 && currentRole === "student" && studentLevel() < 2) {
        gameOpenSheet(`<h2>🔒 ${biH("المستوى الثاني", "lvlLockedT")}</h2>
            <p class="gb-sheet-sub" style="font-size:17px">${biH("سيفتحه لك معلّمك عندما تُتقن الحروف. واصل التعلّم!", "lvlLockedS")}</p>
            <div dir="ltr" style="font-size:54px;text-align:center">📖 ➡️ 🧩</div>`);
        return;
    }
    _setMenuLevelBase(n);
};
// Le bouton du niveau 2 affiche un cadenas pour l'élève du niveau 1 ; bandeau « révision » pour l'élève du niveau 2 au niveau 1
const _applyMenuLevelBase = applyMenuLevel;
applyMenuLevel = function () {
    _applyMenuLevelBase();
    const b2 = document.getElementById("lvl-btn-2");
    if (b2 && currentRole === "student") b2.classList.toggle("lvl-locked", studentLevel() < 2);
    if (b2 && studentLevel() < 2 && !b2.querySelector(".lvl-lock")) b2.insertAdjacentHTML("beforeend", `<span class="lvl-lock">🔒</span>`);
    let rev = document.getElementById("lvl-rev-banner");
    const show = currentRole === "student" && studentLevel() === 2 && _menuLevel === 1;
    if (show && !rev) { rev = document.createElement("div"); rev.id = "lvl-rev-banner"; rev.className = "lvl-rev-banner"; document.getElementById("lvl-switch")?.after(rev); }
    if (rev) { rev.classList.toggle("hidden", !show); rev.innerHTML = `🔁 ${bi2("مراجعة المستوى الأول — النجوم تُربح في المستوى الثاني", "lvlRevBanner")}`; }
};
// Logout : on oublie le niveau de la session
const _logoutLvl = window.logout;
window.logout = (...a) => { window._lvlOpened = null; _studentLevel = 1; return _logoutLvl?.(...a); };
Object.assign(DYNAMIC_I18N, {
    lvlRevToast:  { fr:"Révision : les étoiles se gagnent au niveau 2", nl:"Herhaling: sterren verdien je in niveau 2", en:"Review: stars are earned in level 2", es:"Repaso: las estrellas se ganan en el nivel 2" },
    lvlRevBanner: { fr:"Révision du niveau 1 — les étoiles se gagnent au niveau 2", nl:"Herhaling van niveau 1 — sterren verdien je in niveau 2", en:"Level 1 review — stars are earned in level 2", es:"Repaso del nivel 1 — las estrellas se ganan en el nivel 2" },
    lvlChange:    { fr:"Changer le niveau", nl:"Niveau wijzigen", en:"Change level", es:"Cambiar el nivel" },
    lvlAskOpen:   { fr:"Ouvrir le niveau 2 pour cet élève ?", nl:"Niveau 2 openen voor deze leerling?", en:"Open level 2 for this pupil?", es:"¿Abrir el nivel 2 para este alumno?" },
    lvlAskBack:   { fr:"Remettre cet élève au niveau 1 ?", nl:"Deze leerling terugzetten naar niveau 1?", en:"Move this pupil back to level 1?", es:"¿Devolver a este alumno al nivel 1?" },
    lvlLockedT:   { fr:"Niveau 2", nl:"Niveau 2", en:"Level 2", es:"Nivel 2" },
    lvlLockedS:   { fr:"Ton professeur l'ouvrira quand tu maîtriseras les lettres. Continue d'apprendre !", nl:"Je leraar opent het als je de letters beheerst. Blijf leren!", en:"Your teacher will open it once you master the letters. Keep learning!", es:"Tu profesor lo abrirá cuando domines las letras. ¡Sigue aprendiendo!" },
});


// ============================================================
//  🖥️ MODE TABLEAU (CLASSE) — pour le tableau interactif
//  Le professeur ouvre ce mode depuis son tableau de bord. Chaque élève vient à tour de rôle :
//  il apprend les lettres et répond à un petit quiz d'écoute. « Élève suivant » remet tout à zéro.
//  Rien n'est enregistré dans le cloud : seul un classement de la séance reste affiché, jusqu'à la fermeture.
// ============================================================
const BD = { turn: 1, name: "", stars: 0, asked: 0, view: "learn", li: 0, q: null, board: [], audio: null, timers: [] };
const bdT = (ar, key) => bi(ar, key);
function bdStop() { BD.timers.forEach(clearTimeout); BD.timers = []; if (BD.audio) { try { BD.audio.pause(); } catch (e) {} } }
function bdPlay(i) {
    bdStop();
    const a = new Audio(lettres[i].son); BD.audio = a;
    try { window.boostPlayer?.(a); } catch (e) {}
    a.play().catch(() => {});
}
const bdDefaultName = n => `التلميذ ${n}`;
window.openBoard = () => {
    let o = document.getElementById("board");
    if (!o) { o = document.createElement("div"); o.id = "board"; document.body.appendChild(o); }
    Object.assign(BD, { turn: 1, name: "", stars: 0, asked: 0, view: "learn", li: 0, q: null, board: [] });
    document.body.classList.add("board-on");
    try { document.documentElement.requestFullscreen?.(); } catch (e) {}
    bdRender();
};
window.closeBoard = () => {
    bdStop(); document.getElementById("board")?.remove(); document.body.classList.remove("board-on");
    try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
};
function bdRender() {
    const o = document.getElementById("board"); if (!o) return;
    const name = BD.name || bdDefaultName(BD.turn);
    o.innerHTML = `
      <div class="bd-top">
        <button class="bd-btn bd-quit" onclick="closeBoard()">✕</button>
        <div class="bd-who"><span>👦👧</span><input id="bd-name" value="${name.replace(/"/g, "&quot;")}" onchange="BD_setName(this.value)" onfocus="this.select()"></div>
        <div class="bd-stars">⭐ <b dir="ltr">${BD.stars}</b></div>
        <button class="bd-btn ${BD.view === "learn" ? "on" : ""}" onclick="bdView('learn')">📖 ${bdT("تعلّم", "bdLearn")}</button>
        <button class="bd-btn ${BD.view === "quiz" ? "on" : ""}" onclick="bdView('quiz')">🎯 ${bdT("اختبار", "bdQuiz")}</button>
        <button class="bd-btn" onclick="bdShowBoard()">🏆</button>
        <button class="bd-btn bd-next" onclick="bdNext()">➡️ ${bdT("التلميذ التالي", "bdNext")}</button>
      </div>
      <div class="bd-main" id="bd-main"></div>`;
    BD.view === "quiz" ? bdQuizRound() : bdLearn();
}
window.BD_setName = v => { BD.name = (v || "").trim(); };
window.bdView = v => { bdStop(); BD.view = v; if (v === "quiz") BD.q = { round: 0, total: 5, done: false }; bdRender(); };
// --- 📖 Apprendre : la grille des 28 lettres, puis la lettre en très grand ---
function bdLearn() {
    const m = document.getElementById("bd-main");
    m.innerHTML = `<div class="bd-grid">${lettres.map((x, i) => `<button class="bd-letter" style="--c:${["#FF6B6B","#4D96FF","#F5A623","#9B5DE5","#2BB673","#00A6C8","#F15BB5"][i % 7]}" onclick="bdOpen(${i})">${x.l}</button>`).join("")}</div>`;
}
window.bdOpen = i => {
    BD.li = (i + lettres.length) % lettres.length;
    const x = lettres[BD.li], m = document.getElementById("bd-main");
    m.innerHTML = `<div class="bd-card">
        <button class="bd-arrow" onclick="bdOpen(${BD.li - 1})">➡</button>
        <div class="bd-big" onclick="bdPlay(${BD.li})">${x.l}</div>
        <div class="bd-forms">${(x.formes || []).map(f => `<span>${f}</span>`).join("")}</div>
        <div class="bd-word">${x.img ? `<img src="${x.img}" alt="" onerror="this.remove()">` : ""}<span>${x.mot || ""}</span></div>
        <div class="bd-row"><button class="bd-btn bd-listen" onclick="bdPlay(${BD.li})">🔊 ${bdT("استمع", "wListen")}</button>
            <button class="bd-btn bd-ok" onclick="bdStar()">⭐ ${bdT("أحسنت!", "bdWell")}</button>
            <button class="bd-btn" onclick="bdLearn()">🔠</button></div>
        <button class="bd-arrow" onclick="bdOpen(${BD.li + 1})">⬅</button>
    </div>`;
    BD.timers.push(setTimeout(() => bdPlay(BD.li), 300));
};
window.bdStar = () => { BD.stars++; gameSound("ok"); bdUpdateStars(); bdBurst("⭐"); };
function bdUpdateStars() { const b = document.querySelector("#board .bd-stars b"); if (b) b.textContent = BD.stars; }
function bdBurst(e) {
    const o = document.getElementById("board"); if (!o) return;
    for (let k = 0; k < 14; k++) {
        const s = document.createElement("span"); s.className = "bd-burst"; s.textContent = e;
        s.style.left = (10 + Math.random() * 80) + "%"; s.style.animationDelay = (Math.random() * .3) + "s";
        o.appendChild(s); setTimeout(() => s.remove(), 1600);
    }
}
// --- 🎯 Quiz : on entend une lettre, l'élève touche la bonne parmi 4 (5 questions par élève) ---
function bdQuizRound() {
    bdStop();
    const q = BD.q || (BD.q = { round: 0, total: 5, done: false }), m = document.getElementById("bd-main");
    if (q.round >= q.total) {
        m.innerHTML = `<div class="bd-card bd-end"><div class="bd-big">${BD.stars >= 4 ? "🏆" : "🌟"}</div>
            <h2>${bdT("أحسنت", "bdWell")} ${BD.name || bdDefaultName(BD.turn)}!</h2>
            <div class="bd-row"><button class="bd-btn bd-next" onclick="bdNext()">➡️ ${bdT("التلميذ التالي", "bdNext")}</button>
            <button class="bd-btn" onclick="bdView('quiz')">🔁</button></div></div>`;
        bdBurst("🎉"); gameSound("fanfare");
        return;
    }
    const ans = Math.floor(Math.random() * lettres.length);
    const opts = shuffle([ans, ...shuffle(lettres.map((_, i) => i).filter(i => i !== ans)).slice(0, 3)]);
    q.ans = ans; q.lock = false;
    m.innerHTML = `<div class="bd-card">
        <div class="bd-qhead"><span dir="ltr">${q.round + 1} / ${q.total}</span><button class="bd-btn bd-listen" onclick="bdPlay(${ans})">🔊 ${bdT("استمع", "wListen")}</button></div>
        <div class="bd-opts">${opts.map(i => `<button class="bd-opt" id="bdo-${i}" onclick="bdAnswer(${i})">${lettres[i].l}</button>`).join("")}</div></div>`;
    BD.timers.push(setTimeout(() => bdPlay(ans), 400));
}
window.bdAnswer = i => {
    const q = BD.q; if (!q || q.lock) return;
    const b = document.getElementById("bdo-" + i);
    if (i === q.ans) {
        q.lock = true; b.classList.add("ok"); BD.stars++; bdUpdateStars(); gameSound("ok"); bdBurst("⭐");
        BD.timers.push(setTimeout(() => { q.round++; bdQuizRound(); }, 1400));
    } else { b.classList.add("bad"); b.disabled = true; gameSound("no"); }
};
// --- ➡️ Élève suivant : on note le tour dans le classement, puis tout repart à zéro ---
window.bdNext = () => {
    bdStop();
    const name = BD.name || bdDefaultName(BD.turn);
    if (BD.stars > 0 || BD.name) BD.board.push({ name, stars: BD.stars });
    const o = document.getElementById("board");
    const card = document.createElement("div"); card.className = "bd-swap";
    card.innerHTML = `<div><div class="bd-big">👏</div><h2>${name} : ⭐ ${BD.stars}</h2><p>${bdT("دور التلميذ التالي!", "bdNextTurn")}</p></div>`;
    o.appendChild(card);
    setTimeout(() => {
        card.remove();
        Object.assign(BD, { turn: BD.turn + 1, name: "", stars: 0, q: { round: 0, total: 5, done: false } });
        bdRender();
        const inp = document.getElementById("bd-name"); if (inp) { inp.focus(); inp.select(); }
    }, 1800);
};
window.bdShowBoard = () => {
    const rows = [...BD.board].sort((a, b) => b.stars - a.stars);
    const o = document.getElementById("board");
    const card = document.createElement("div"); card.className = "bd-swap bd-rank"; card.onclick = () => card.remove();
    card.innerHTML = `<div><h2>🏆 ${bdT("ترتيب الحصّة", "bdRank")}</h2>
        ${rows.length ? `<ol>${rows.map((r, k) => `<li><span>${["🥇","🥈","🥉"][k] || "⭐"} ${r.name}</span><b dir="ltr">${r.stars}</b></li>`).join("")}</ol>` : `<p>—</p>`}
        <p class="bd-hint">${bdT("يُمسح الترتيب عند إغلاق السبّورة", "bdRankHint")}</p></div>`;
    o.appendChild(card);
};
document.addEventListener("keydown", e => { if (e.key === "Escape" && document.getElementById("board") && !document.fullscreenElement) closeBoard(); });
Object.assign(DYNAMIC_I18N, {
    resetStuTip: { fr:"Remettre la progression de l'élève à zéro", nl:"Voortgang van de leerling op nul zetten", en:"Reset the pupil's progress", es:"Poner a cero el progreso del alumno" },
    resetStuAsk: { fr:"Remettre la progression de cet élève à zéro ? Lettres, voyelles, quiz, Coran, étoiles et badges seront effacés. Son niveau et sa photo sont gardés.", nl:"De voortgang van deze leerling op nul zetten? Letters, klinkers, quizzen, Koran, sterren en badges worden gewist. Niveau en foto blijven behouden.", en:"Reset this pupil's progress? Letters, vowels, quizzes, Quran, stars and badges will be erased. Level and photo are kept.", es:"¿Poner a cero el progreso de este alumno? Se borrarán letras, vocales, pruebas, Corán, estrellas e insignias. Se conservan su nivel y su foto." },
    bdPupil:    { fr:"Élève", nl:"Leerling", en:"Pupil", es:"Alumno" },
    bdLearn:    { fr:"Apprendre", nl:"Leren", en:"Learn", es:"Aprender" },
    bdQuiz:     { fr:"Quiz", nl:"Quiz", en:"Quiz", es:"Quiz" },
    bdNext:     { fr:"Élève suivant", nl:"Volgende leerling", en:"Next pupil", es:"Siguiente alumno" },
    bdWell:     { fr:"Bravo", nl:"Goed zo", en:"Well done", es:"Bravo" },
    bdNextTurn: { fr:"Au tour de l'élève suivant !", nl:"De volgende leerling is aan de beurt!", en:"Next pupil's turn!", es:"¡Le toca al siguiente alumno!" },
    bdRank:     { fr:"Classement de la séance", nl:"Klassement van de les", en:"Session ranking", es:"Clasificación de la sesión" },
    bdRankHint: { fr:"Le classement s'efface à la fermeture du tableau", nl:"Het klassement wordt gewist bij het sluiten", en:"The ranking is cleared when the board closes", es:"La clasificación se borra al cerrar la pizarra" },
});


// ============================================================
//  🔈 ANNONCES VOCALES DU MENU (voix du professeur, sons/menu/<clé>.mp3)
//  Quand l'élève touche un niveau, un onglet, un sous-menu ou un bouton, il entend son nom.
//  Seulement côté élève, jamais pendant une visite guidée. Un fichier absent est simplement ignoré.
//  Quand l'activité joue aussitôt un son (mot, lettre), elle attend la fin de l'annonce.
// ============================================================
const SAY_TAB = { learn:"menu_learn", harakat:"menu_harakat", quiz:"menu_quiz", games:"menu_games", trace:"menu_trace",
    exercises:"menu_exercises", vocab:"menu_vocab", quran:"menu_quran", words:"menu_words", rules:"menu_rules", themes:"menu_themes" };
const SAY_THEME = { fam:"sub_family", dar:"sub_house", sch:"sub_school", col:"sub_colors", num:"sub_numbers", body:"sub_body", food:"sub_food" };
const SAY_VOCAB = { all:"sub_all", letters:"sub_letters", family:"sub_family", colors:"sub_colors", body:"sub_body", house:"sub_house" };
const SAY_QUIZ = { image:"sub_q_image", letter:"sub_q_letter", word:"sub_q_word", harakat:"sub_q_syllable" };
let _sayAudio = null;
const sayOn = () => currentRole === "student" && !window._tourRunning;
// Joue l'annonce ; renvoie une promesse résolue à la fin (ou tout de suite si pas de fichier)
function say(key) {
    return new Promise(resolve => {
        if (!key || !sayOn()) return resolve(0);
        try { _sayAudio?.pause(); } catch (e) {}
        const a = new Audio(`sons/menu/${key}.mp3`); _sayAudio = a;
        const t0 = Date.now(); let done = false;
        const end = () => { if (!done) { done = true; resolve(Date.now() - t0); } };
        a.onended = end; a.onerror = end;
        a.play().catch(end);
        setTimeout(end, 4500);
    });
}
// Annonce, puis lance l'activité (pour ne pas mélanger la voix de l'annonce et le premier son)
const sayThen = (key, fn) => say(key).then(() => fn());
window.sayMenu = say;

// Niveaux
const _setMenuLevelSay = window.setMenuLevel;
// annonce seulement sur un vrai clic de l'élève (pas à l'ouverture automatique du menu)
const userClick = () => !!(window.event && window.event.isTrusted && window.event.type === "click");
window.setMenuLevel = (n) => {
    if (userClick() && currentRole === "student" && !(n === 2 && studentLevel() < 2)) { say(n === 2 ? "menu_niv2" : "menu_niv1"); window._sayHoldUntil = Date.now() + 1500; }
    _setMenuLevelSay(n);
};
// Onglets (niveau 1 et 2)
const _switchTabSay = window.switchTab;
window.switchTab = (name, btn) => {
    const id = (btn?.id || "").replace("tab-btn-", "");
    if (userClick() && btn && btn.classList?.contains("tab-btn") && !btn.classList.contains("active") && !(Date.now() < (window._sayHoldUntil || 0))) say(SAY_TAB[id] || SAY_TAB[name]);
    _switchTabSay(name, btn);
};
// Quiz du niveau 1 : le choix du type de quiz (le quiz attend la fin de l'annonce)
["startQuiz"].forEach(fn => { const f = window[fn]; if (typeof f === "function") window[fn] = (m, ...r) => sayThen(SAY_QUIZ[m], () => f(m, ...r)); });
{ const f = window.startHarakatQuizMenu; if (typeof f === "function") window.startHarakatQuizMenu = (...r) => sayThen("sub_q_syllable", () => f(...r)); }
// Vocabulaire du niveau 1
{ const f = window.filterVocab; if (typeof f === "function") window.filterVocab = (c, b) => { say(SAY_VOCAB[c]); return f(c, b); }; }
// Jeux
{ const f = window.balloonsStart; if (typeof f === "function") window.balloonsStart = (...r) => sayThen("sub_g_balloons", () => f(...r)); }
{ const f = window.memoryStart; if (typeof f === "function") window.memoryStart = (...r) => sayThen("sub_g_memory", () => f(...r)); }
// Écran d'une lettre
{ const f = window.flipCard; window.flipCard = () => { say("btn_flip"); f(); }; }
{ const f = window.nextLetter; window.nextLetter = () => { if (sayOn()) window._sayDelay = 1300; say("btn_next"); f(); }; }
{ const f = window.prevLetter; window.prevLetter = () => { if (sayOn()) window._sayDelay = 1500; say("btn_prev"); f(); }; }
{ const f = window.markLearned; if (typeof f === "function") window.markLearned = (...r) => { say("btn_got"); return f(...r); }; }
// Niveau 2 : les activités et les thèmes
{ const f = window.wordsGrid; window.wordsGrid = (...r) => { if (!document.querySelector(".w-grid")) say("sub_w_learn"); return f(...r); }; }
{ const f = window.wordsBuildStart; window.wordsBuildStart = () => sayThen("sub_w_build", f); }
{ const f = window.wordsHearStart; window.wordsHearStart = (test) => sayThen(test ? "sub_w_test" : "sub_w_hear", () => f(test)); }
{ const f = window.wordsSortStart; window.wordsSortStart = (test) => sayThen(test ? "sub_w_test" : "sub_w_sort", () => f(test)); }
{ const f = window.wordsThemePick; window.wordsThemePick = (kind) => { say(kind === "pic" ? "sub_w_pic" : kind === "hear" ? "sub_w_hear" : "sub_w_theme_test"); return f(kind); }; }
{ const f = window.wordsThemeGo; window.wordsThemeGo = (kind, g) => { document.querySelectorAll(".gb-modal-bg").forEach(m => m.remove()); return sayThen(SAY_THEME[g], () => f(kind, g)); }; }
// Le choix du champion
{ const f = window.openPetPicker; window.openPetPicker = (...r) => { say("champ_choose"); return f(...r); }; }
{ const f = window.chooseChamp; window.chooseChamp = (k) => { say(k === "lift" ? "champ_lift" : k === "duel" ? "champ_duel" : "champ_pet"); return f(k); }; }
// Retour au menu depuis l'écran d'une lettre
document.addEventListener("click", e => { const b = e.target.closest?.("#screen-letter .btn-back, #screen-letter [onclick*='showMenu']"); if (b) say("btn_back"); }, true);
