import type { AppSettings } from '../chess/types';

export type LangCode = AppSettings['language'];

const DICT: Record<
  LangCode,
  {
    navPlay: string;
    navAnalyze: string;
    navPuzzles: string;
    navOpenings: string;
    navLibrary: string;
    navArena: string;
    navProfile: string;
    navSettings: string;
    quickPlay: string;
    signIn: string;
    guestMode: string;
    tagline: string;
    playComputer: string;
    passAndPlay: string;
    playOnline: string;
    playFriend: string;
    tournaments: string;
    puzzles: string;
    openingExplorer: string;
    analysisStudio: string;
    savedGames: string;
    learnChess: string;
    variants960: string;
    practiceMode: string;
    settings: string;
    profile: string;
    recentGames: string;
    dailyPuzzle: string;
    recommendedOpenings: string;
    recentOpponents: string;
    publishedBy: string;
  }
> = {
  en: {
    navPlay: 'Play',
    navAnalyze: 'Analyze',
    navPuzzles: 'Puzzles',
    navOpenings: 'Openings',
    navLibrary: 'Library',
    navArena: 'Arena',
    navProfile: 'Profile',
    navSettings: 'Settings',
    quickPlay: 'Quick Play',
    signIn: 'Sign In',
    guestMode: 'Guest',
    tagline: 'Think. Play. Master.',
    playComputer: 'Play vs Computer',
    passAndPlay: 'Pass & Play',
    playOnline: 'Play Online',
    playFriend: 'Play with a Friend',
    tournaments: 'Tournament Arena',
    puzzles: 'Chess Puzzles',
    openingExplorer: 'Opening Explorer',
    analysisStudio: 'Analysis Studio',
    savedGames: 'Game Library',
    learnChess: 'Learn Chess',
    variants960: 'Chess960 & Variants',
    practiceMode: 'Practice Mode',
    settings: 'Settings',
    profile: 'Player Profile',
    recentGames: 'Recent Games',
    dailyPuzzle: 'Daily Puzzle',
    recommendedOpenings: 'Recommended Openings',
    recentOpponents: 'Recently Played Opponents',
    publishedBy: 'SB Chess – Published by SB',
  },
  es: {
    navPlay: 'Jugar',
    navAnalyze: 'Analizar',
    navPuzzles: 'Táctica',
    navOpenings: 'Aperturas',
    navLibrary: 'Biblioteca',
    navArena: 'Torneos',
    navProfile: 'Perfil',
    navSettings: 'Ajustes',
    quickPlay: 'Partida Rápida',
    signIn: 'Iniciar Sesión',
    guestMode: 'Invitado',
    tagline: 'Piensa. Juega. Domina.',
    playComputer: 'Jugar vs Computadora',
    passAndPlay: 'Pass & Play Local',
    playOnline: 'Jugar en Línea',
    playFriend: 'Jugar con un Amigo',
    tournaments: 'Arena de Torneos',
    puzzles: 'Problemas de Ajedrez',
    openingExplorer: 'Explorador de Aperturas',
    analysisStudio: 'Estudio de Análisis',
    savedGames: 'Biblioteca de Partidas',
    learnChess: 'Aprender Ajedrez',
    variants960: 'Chess960 y Variantes',
    practiceMode: 'Modo Práctica',
    settings: 'Configuración',
    profile: 'Perfil del Jugador',
    recentGames: 'Partidas Recientes',
    dailyPuzzle: 'Problema Diario',
    recommendedOpenings: 'Aperturas Recomendadas',
    recentOpponents: 'Rivales Recientes',
    publishedBy: 'SB Chess – Published by SB',
  },
  fr: {
    navPlay: 'Jouer',
    navAnalyze: 'Analyser',
    navPuzzles: 'Puzzles',
    navOpenings: 'Ouvertures',
    navLibrary: 'Bibliothèque',
    navArena: 'Tournois',
    navProfile: 'Profil',
    navSettings: 'Paramètres',
    quickPlay: 'Partie Rapide',
    signIn: 'Connexion',
    guestMode: 'Invité',
    tagline: 'Penser. Jouer. Maîtriser.',
    playComputer: 'Jouer vs Ordinateur',
    passAndPlay: 'Pass & Play Local',
    playOnline: 'Jouer en Ligne',
    playFriend: 'Jouer avec un Ami',
    tournaments: 'Arène des Tournois',
    puzzles: 'Puzzles Tactiques',
    openingExplorer: "Explorateur d'Ouvertures",
    analysisStudio: "Studio d'Analyse",
    savedGames: 'Bibliothèque de Parties',
    learnChess: 'Apprendre les Échecs',
    variants960: 'Chess960 & Variantes',
    practiceMode: 'Mode Entraînement',
    settings: 'Paramètres',
    profile: 'Profil Joueur',
    recentGames: 'Parties Récentes',
    dailyPuzzle: 'Puzzle du Jour',
    recommendedOpenings: 'Ouvertures Recommandées',
    recentOpponents: 'Adversaires Récents',
    publishedBy: 'SB Chess – Published by SB',
  },
  de: {
    navPlay: 'Spielen',
    navAnalyze: 'Analysieren',
    navPuzzles: 'Taktik',
    navOpenings: 'Eröffnungen',
    navLibrary: 'Bibliothek',
    navArena: 'Turniere',
    navProfile: 'Profil',
    navSettings: 'Einstellungen',
    quickPlay: 'Schnellspiel',
    signIn: 'Anmelden',
    guestMode: 'Gast',
    tagline: 'Denken. Spielen. Meistern.',
    playComputer: 'Gegen Computer',
    passAndPlay: 'Pass & Play Lokal',
    playOnline: 'Online Spielen',
    playFriend: 'Mit Freund Spielen',
    tournaments: 'Turnier-Arena',
    puzzles: 'Schachaufgaben',
    openingExplorer: 'Eröffnungs-Explorer',
    analysisStudio: 'Analyse-Studio',
    savedGames: 'Partie-Bibliothek',
    learnChess: 'Schach Lernen',
    variants960: 'Chess960 & Varianten',
    practiceMode: 'Übungsmodus',
    settings: 'Einstellungen',
    profile: 'Spielerprofil',
    recentGames: 'Letzte Partien',
    dailyPuzzle: 'Tagesaufgabe',
    recommendedOpenings: 'Empfohlene Eröffnungen',
    recentOpponents: 'Letzte Gegner',
    publishedBy: 'SB Chess – Published by SB',
  },
  hi: {
    navPlay: 'खेलें',
    navAnalyze: 'विश्लेषण',
    navPuzzles: 'पहेलियाँ',
    navOpenings: 'ओपनिंग',
    navLibrary: 'संग्रह',
    navArena: 'टूर्नामेंट',
    navProfile: 'प्रोफ़ाइल',
    navSettings: 'सेटिंग्स',
    quickPlay: 'त्वरित खेल',
    signIn: 'साइन इन',
    guestMode: 'अतिथि',
    tagline: 'सोचें। खेलें। महारत हासिल करें।',
    playComputer: 'कंप्यूटर से खेलें',
    passAndPlay: 'पास और प्ले (स्थानीय)',
    playOnline: 'ऑनलाइन खेलें',
    playFriend: 'मित्र के साथ खेलें',
    tournaments: 'टूर्नामेंट एरीना',
    puzzles: 'शतरंज पहेलियाँ',
    openingExplorer: 'ओपनिंग एक्सप्लोरर',
    analysisStudio: 'विश्लेषण स्टूडियो',
    savedGames: 'गेम लाइब्रेरी',
    learnChess: 'शतरंज सीखें',
    variants960: 'Chess960 और वेरिएंट',
    practiceMode: 'अभ्यास मोड',
    settings: 'सेटिंग्स',
    profile: 'खिलाड़ी प्रोफ़ाइल',
    recentGames: 'हाल के खेल',
    dailyPuzzle: 'दैनिक पहेली',
    recommendedOpenings: 'अनुशंसित ओपनिंग',
    recentOpponents: 'हाल के प्रतिद्वंद्वी',
    publishedBy: 'SB Chess – Published by SB',
  },
};

export function t(lang: LangCode): (typeof DICT)['en'] {
  return DICT[lang] || DICT.en;
}
