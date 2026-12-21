/**
 * @file app/types/music.js
 * Normalized music ecosystem schemas, constants, languages, moods, and defaults
 * shared across server providers and client UI components.
 */

export const APP_VERSION = '2.0';

export const SUPPORTED_LANGUAGES = [
  { id: 'hindi', label: 'Hindi', nativeLabel: 'हिन्दी', glyph: 'हि', cardBg: 'linear-gradient(135deg, #2b4470 0%, #19263e 100%)' },
  { id: 'english', label: 'English', nativeLabel: 'English', glyph: 'Aa', cardBg: 'linear-gradient(135deg, #6e3b23 0%, #3a1f14 100%)' },
  { id: 'tamil', label: 'Tamil', nativeLabel: 'தமிழ்', glyph: 'த', cardBg: 'linear-gradient(135deg, #724a1e 0%, #3c2610 100%)' },
  { id: 'telugu', label: 'Telugu', nativeLabel: 'తెలుగు', glyph: 'తె', cardBg: 'linear-gradient(135deg, #1f4f66 0%, #122d3b 100%)' },
  { id: 'kannada', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', glyph: 'ಕ', cardBg: 'linear-gradient(135deg, #6d262b 0%, #3a1418 100%)' },
  { id: 'malayalam', label: 'Malayalam', nativeLabel: 'മലയാളം', glyph: 'മ', cardBg: 'linear-gradient(135deg, #4b2d68 0%, #281838 100%)' },
  { id: 'marathi', label: 'Marathi', nativeLabel: 'मराठी', glyph: 'म', cardBg: 'linear-gradient(135deg, #6c2748 0%, #391527 100%)' },
  { id: 'bengali', label: 'Bengali', nativeLabel: 'বাংলা', glyph: 'বা', cardBg: 'linear-gradient(135deg, #6e2336 0%, #3a121d 100%)' },
  { id: 'punjabi', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ', glyph: 'ਪ', cardBg: 'linear-gradient(135deg, #1d5738 0%, #102f1f 100%)' },
  { id: 'gujarati', label: 'Gujarati', nativeLabel: 'ગુજરાતી', glyph: 'ગુ', cardBg: 'linear-gradient(135deg, #353675 0%, #1c1d42 100%)' },
  { id: 'odia', label: 'Odia', nativeLabel: 'ଓଡ଼ିଆ', glyph: 'ଓ', cardBg: 'linear-gradient(135deg, #1c555f 0%, #0f2e34 100%)' },
  { id: 'spanish', label: 'Spanish', nativeLabel: 'Español', glyph: 'Ñ', cardBg: 'linear-gradient(135deg, #733a1e 0%, #3d1f11 100%)' },
  { id: 'korean', label: 'Korean', nativeLabel: '한국어', glyph: '한', cardBg: 'linear-gradient(135deg, #482e70 0%, #26183d 100%)' },
  { id: 'japanese', label: 'Japanese', nativeLabel: '日本語', glyph: 'あ', cardBg: 'linear-gradient(135deg, #273e6e 0%, #14213d 100%)' },
  { id: 'french', label: 'French', nativeLabel: 'Français', glyph: 'Fr', cardBg: 'linear-gradient(135deg, #3c5222 0%, #202c13 100%)' },
  { id: 'arabic', label: 'Arabic', nativeLabel: 'العربية', glyph: 'ع', cardBg: 'linear-gradient(135deg, #6b4f1b 0%, #392a0e 100%)' },
  { id: 'portuguese', label: 'Portuguese', nativeLabel: 'Português', glyph: 'Pt', cardBg: 'linear-gradient(135deg, #1b5643 0%, #0f2e24 100%)' },
  { id: 'german', label: 'German', nativeLabel: 'Deutsch', glyph: 'De', cardBg: 'linear-gradient(135deg, #374151 0%, #1b212a 100%)' },
];

export const MOOD_DISCOVERY_ITEMS = [
  {
    id: 'romantic',
    label: 'Romantic',
    query: 'love hits bollywood romantic',
    playlistKeywords: ['romantic hits', 'love songs', 'ishq love ballads', 'best love'],
    itunesQuery: 'romantic love songs hits',
    subtitle: 'Love ballads & soulful duets',
    gradient: 'from-rose-600/80 via-pink-700/70 to-indigo-950',
    accent: '#fb7185',
  },
  {
    id: 'sad',
    label: 'Sad & Heartbreak',
    query: 'heartbreak bewafa emotional hits',
    playlistKeywords: ['heartbreak hits', 'dard bhare gaane', 'emotional hits', 'broken heart'],
    itunesQuery: 'heartbreak emotional ballads',
    subtitle: 'Melancholy & emotional acoustics',
    gradient: 'from-slate-600/80 via-blue-900/70 to-slate-950',
    accent: '#60a5fa',
  },
  {
    id: 'chill',
    label: 'Chill & Unwind',
    query: 'chill acoustic indie vibes',
    playlistKeywords: ['chill vibes', 'late night chill', 'unplugged acoustic', 'easy listening'],
    itunesQuery: 'chill acoustic indie mix',
    subtitle: 'Laid-back grooves & easy listening',
    gradient: 'from-cyan-600/80 via-teal-800/70 to-slate-950',
    accent: '#22d3ee',
  },
  {
    id: 'workout',
    label: 'Workout & Gym',
    query: 'gym workout pump motivation beats',
    playlistKeywords: ['workout hits', 'gym motivation', 'power beats', 'cardio pump'],
    itunesQuery: 'workout gym motivation hits',
    subtitle: 'High-BPM motivation & bass',
    gradient: 'from-amber-600/80 via-orange-700/70 to-zinc-950',
    accent: '#f59e0b',
  },
  {
    id: 'party',
    label: 'Party & Dance',
    query: 'dance floor club bollywood bangers',
    playlistKeywords: ['party anthems', 'dance hits', 'club bangers', 'dj party mix'],
    itunesQuery: 'dance club party hits',
    subtitle: 'Club bangers & floor fillers',
    gradient: 'from-fuchsia-600/80 via-purple-800/70 to-slate-950',
    accent: '#e879f9',
  },
  {
    id: 'lofi',
    label: 'Lo-Fi & Slowed',
    query: 'lofi slowed reverb chill',
    playlistKeywords: ['lofi hits', 'slowed and reverb', 'lofi chillhop', 'midnight lofi'],
    itunesQuery: 'lofi chill beats',
    subtitle: 'Late night slowed & warm vinyl',
    gradient: 'from-indigo-600/80 via-violet-900/70 to-slate-950',
    accent: '#818cf8',
  },
  {
    id: 'sufi',
    label: 'Sufi & Soul',
    query: 'sufi qawwali coke studio',
    playlistKeywords: ['sufi hits', 'sufi qawwali', 'nusrat rahat sufi', 'soulful sufi'],
    itunesQuery: 'sufi qawwali classics',
    subtitle: 'Mystic Sufi, Qawwali & poetry',
    gradient: 'from-emerald-700/80 via-teal-900/70 to-stone-950',
    accent: '#10b981',
  },
  {
    id: 'indie',
    label: 'Indie & Acoustic',
    query: 'indian indie acoustic singer songwriter',
    playlistKeywords: ['indie india', 'acoustic unplugged', 'indian indie pop', 'fresh indie'],
    itunesQuery: 'indie acoustic folk hits',
    subtitle: 'Independent voices & unplugged sessions',
    gradient: 'from-lime-600/80 via-emerald-800/70 to-slate-950',
    accent: '#84cc16',
  },
  {
    id: 'hiphop',
    label: 'Hip-Hop & Rap',
    query: 'desi hip hop rap trap hits',
    playlistKeywords: ['desi hip hop', 'rap cypher', 'indian rap hits', 'hip hop bangers'],
    itunesQuery: 'hip hop rap chart hits',
    subtitle: 'Desi hip-hop, trap & hard bars',
    gradient: 'from-red-600/80 via-zinc-800/80 to-black',
    accent: '#ef4444',
  },
  {
    id: 'pop',
    label: 'Pop & Synth',
    query: 'top pop viral chart hits',
    playlistKeywords: ['pop hits', 'trending pop', 'top pop charts', 'viral pop'],
    itunesQuery: 'top pop hits playlist',
    subtitle: 'Catchy modern pop & viral hooks',
    gradient: 'from-pink-500/80 via-rose-800/70 to-slate-950',
    accent: '#f472b6',
  },
  {
    id: 'classical',
    label: 'Classical & Ghazals',
    query: 'ghazal jagjit singh hindustani classical',
    playlistKeywords: ['evergreen ghazals', 'best ghazals', 'indian classical', 'jagjit ghazals'],
    itunesQuery: 'classical instrumental ghazals',
    subtitle: 'Timeless ghazals & classical raagas',
    gradient: 'from-yellow-700/80 via-amber-900/70 to-stone-950',
    accent: '#eab308',
  },
  {
    id: 'devotional',
    label: 'Devotional & Bhakti',
    query: 'bhajan aarti chalisa bhakti',
    playlistKeywords: ['morning bhajans', 'bhakti sagar', 'aarti mantra', 'krishna shiva bhajan'],
    itunesQuery: 'indian devotional bhajan mantra',
    subtitle: 'Peaceful mantras, bhajans & chants',
    gradient: 'from-orange-500/80 via-amber-800/70 to-stone-950',
    accent: '#fb923c',
  },
  {
    id: 'focus',
    label: 'Focus & Instrumental',
    query: 'instrumental sitar flute piano study',
    playlistKeywords: ['instrumental hits', 'piano study focus', 'flute sitar calm', 'deep focus'],
    itunesQuery: 'instrumental piano study focus',
    subtitle: 'Instrumental clarity & calm flow',
    gradient: 'from-blue-600/80 via-indigo-800/70 to-slate-950',
    accent: '#3b82f6',
  },
  {
    id: 'travel',
    label: 'Road Trip & Travel',
    query: 'safar highway drive roadtrip',
    playlistKeywords: ['road trip hits', 'long drive mix', 'highway travel', 'safar bollywood'],
    itunesQuery: 'road trip feel good hits',
    subtitle: 'Open road & highway soundtracks',
    gradient: 'from-emerald-600/80 via-cyan-800/70 to-slate-950',
    accent: '#34d399',
  },
  {
    id: 'nostalgic',
    label: '90s & 2000s Retro',
    query: '90s hits kumar sanu udit alka classics',
    playlistKeywords: ['90s evergreen hits', '2000s bollywood hits', 'retro classics', 'golden hits'],
    itunesQuery: '90s 2000s greatest classics',
    subtitle: 'Timeless retro & 2000s gems',
    gradient: 'from-purple-600/80 via-indigo-900/70 to-slate-950',
    accent: '#c084fc',
  },
  {
    id: 'sleep',
    label: 'Sleep & Calm',
    query: 'soothing lullaby peaceful night calm',
    playlistKeywords: ['peaceful sleep', 'calm night melodies', 'soft soothing', 'deep sleep'],
    itunesQuery: 'ambient calm sleep music',
    subtitle: 'Soft melodies for restful nights',
    gradient: 'from-sky-900/80 via-slate-900/80 to-black',
    accent: '#38bdf8',
  },
  {
    id: 'monsoon',
    label: 'Rainy & Monsoon',
    query: 'baarish monsoon rain rimjhim hits',
    playlistKeywords: ['monsoon magic', 'baarish hits', 'rainy day mix', 'rimjhim vibes'],
    itunesQuery: 'rainy day acoustic mellow',
    subtitle: 'Cozy rain & Baarish melodies',
    gradient: 'from-teal-700/80 via-cyan-900/70 to-slate-950',
    accent: '#2dd4bf',
  },
  {
    id: 'rock',
    label: 'Rock & Alternative',
    query: 'rock bands hindi english alternative anthems',
    playlistKeywords: ['rock anthems', 'indian rock bands', 'alternative rock', 'classic rock'],
    itunesQuery: 'alternative classic rock anthems',
    subtitle: 'Electric guitars & band anthems',
    gradient: 'from-rose-800/80 via-stone-900/80 to-black',
    accent: '#f43f5e',
  },
  {
    id: 'punjabi-vibes',
    label: 'Punjabi Beats',
    query: 'punjabi top hits bhangra pop',
    playlistKeywords: ['punjabi top 50', 'punjabi swagger', 'bhangra party', 'patiala peg hits'],
    itunesQuery: 'punjabi hits chart',
    subtitle: 'High-energy Punjabi pop & bhangra',
    gradient: 'from-yellow-500/80 via-orange-800/70 to-zinc-950',
    accent: '#facc15',
  },
  {
    id: 'wedding',
    label: 'Mehfil & Wedding',
    query: 'sangeet mehfil shaadi dance hits',
    playlistKeywords: ['sangeet hits', 'shaadi party', 'mehfil dance', 'wedding celebration'],
    itunesQuery: 'celebration upbeat dance hits',
    subtitle: 'Sangeet, celebration & festive beats',
    gradient: 'from-violet-600/80 via-fuchsia-800/70 to-stone-950',
    accent: '#a78bfa',
  },
];

export const POPULAR_INDIAN_ARTISTS_QUERIES = [
  'Arijit Singh',
  'Shreya Ghoshal',
  'A.R. Rahman',
  'Anirudh Ravichander',
  'Pritam',
  'Sonu Nigam',
  'Armaan Malik',
  'Atif Aslam',
  'Jubin Nautiyal',
  'Sunidhi Chauhan',
  'Diljit Dosanjh',
  'Badshah',
  'Neha Kakkar',
  'KK',
  'Darshan Raval',
  'Sid Sriram',
  'Vishal-Shekhar',
  'Alka Yagnik',
  'Udit Narayan',
  'Yo Yo Honey Singh',
  'AP Dhillon',
  'Sachet Tandon',
  'Shankar Mahadevan',
  'Taylor Swift',
];

export const LANGUAGE_ARTIST_QUERIES = {
  hindi: [
    'Arijit Singh',
    'Shreya Ghoshal',
    'Pritam',
    'Jubin Nautiyal',
    'Armaan Malik',
    'Sonu Nigam',
    'Neha Kakkar',
    'Atif Aslam',
    'KK',
    'Darshan Raval',
    'Vishal-Shekhar',
    'Sunidhi Chauhan',
    'Alka Yagnik',
    'Udit Narayan',
    'Sachet Tandon',
    'Badshah',
    'A.R. Rahman',
    'Yo Yo Honey Singh',
    'Mohit Chauhan',
    'Amit Trivedi',
  ],
  bengali: [
    'Arijit Singh',
    'Shreya Ghoshal',
    'Anupam Roy',
    'Nachiketa Chakraborty',
    'Rupam Islam',
    'Monali Thakur',
    'Lagnajita Chakraborty',
    'Iman Chakraborty',
    'Babul Supriyo',
    'Kumar Sanu',
    'Kishore Kumar',
    'Asha Bhosle',
    'Manna Dey',
    'Srikanto Acharya',
    'Somlata Acharyya Chowdhury',
    'Anjan Dutt',
    'Silajit Majumder',
    'Jeet Gannguli',
    'Pritam',
    'Armaan Malik',
  ],
  punjabi: [
    'Diljit Dosanjh',
    'AP Dhillon',
    'Sidhu Moose Wala',
    'Karan Aujla',
    'Guru Randhawa',
    'Harrdy Sandhu',
    'B Praak',
    'Jass Manak',
    'Ammy Virk',
    'Shubh',
    'Badshah',
    'Yo Yo Honey Singh',
    'Parmish Verma',
    'Gippy Grewal',
    'Sunanda Sharma',
    'Nimrat Khaira',
    'Garry Sandhu',
    'Satinder Sartaaj',
    'Mankirt Aulakh',
    'Arijit Singh',
  ],
  tamil: [
    'Anirudh Ravichander',
    'A.R. Rahman',
    'Sid Sriram',
    'Yuvan Shankar Raja',
    'Harris Jayaraj',
    'Ilaiyaraaja',
    'S.P. Balasubrahmanyam',
    'K.S. Chithra',
    'Shreya Ghoshal',
    'Chinmayi',
    'G.V. Prakash Kumar',
    'Santhosh Narayanan',
    'Dhanush',
    'Karthik',
    'Pradeep Kumar',
    'Shankar Mahadevan',
    'Vijay Antony',
    'Hiphop Tamizha',
    'Haricharan',
    'Jonita Gandhi',
  ],
  telugu: [
    'Sid Sriram',
    'Devi Sri Prasad',
    'Thaman S',
    'A.R. Rahman',
    'Anirudh Ravichander',
    'M.M. Keeravani',
    'S.P. Balasubrahmanyam',
    'Shreya Ghoshal',
    'Armaan Malik',
    'Anurag Kulkarni',
    'Ram Miriyala',
    'Sunitha',
    'K.S. Chithra',
    'Karthik',
    'Haricharan',
    'Hesham Abdul Wahab',
    'Mangli',
    'Geetha Madhuri',
    'Jubin Nautiyal',
    'Arijit Singh',
  ],
  english: [
    'Taylor Swift',
    'The Weeknd',
    'Ed Sheeran',
    'Ariana Grande',
    'Justin Bieber',
    'Billie Eilish',
    'Dua Lipa',
    'Coldplay',
    'Imagine Dragons',
    'Drake',
    'Post Malone',
    'Bruno Mars',
    'Sabrina Carpenter',
    'Shawn Mendes',
    'Charlie Puth',
    'Alan Walker',
    'Maroon 5',
    'Adele',
    'Rihanna',
    'Sia',
  ],
  marathi: [
    'Ajay-Atul',
    'Shreya Ghoshal',
    'Avadhoot Gupte',
    'Sonu Nigam',
    'Aarya Ambekar',
    'Vaishali Samant',
    'Swapnil Bandodkar',
    'Bela Shende',
    'Adarsh Shinde',
    'Suresh Wadkar',
  ],
  malayalam: [
    'K.J. Yesudas',
    'K.S. Chithra',
    'Vineeth Sreenivasan',
    'Vijay Yesudas',
    'Sithara Krishnakumar',
    'Shreya Ghoshal',
    'Hesham Abdul Wahab',
    'Sushin Shyam',
    'Haricharan',
    'Sid Sriram',
  ],
  kannada: [
    'Sonu Nigam',
    'Vijay Prakash',
    'Sanjith Hegde',
    'Rajesh Krishnan',
    'Ananya Bhat',
    'Shreya Ghoshal',
    'Armaan Malik',
    'Arjun Janya',
    'Chandan Shetty',
    'Raghu Dixit',
  ],
  gujarati: [
    'Jignesh Kaviraj',
    'Kinjal Dave',
    'Geeta Rabari',
    'Kirtidan Gadhvi',
    'Aditya Gadhvi',
    'Aishwarya Majmudar',
    'Darshan Raval',
    'Sachin-Jigar',
    'Osman Mir',
    'Parthiv Gohil',
  ],
  odia: [
    'Humane Sagar',
    'Aseema Panda',
    'Mantu Chhuria',
    'Ira Mohanty',
    'Swayam Padhi',
    'Diptirekha Padhi',
    'Kuldeep Pattanaik',
    'Ananya Sritam Nanda',
    'Sricharan Mohanty',
    'Tarique Aziz',
  ],
  spanish: ['Bad Bunny', 'Shakira', 'J Balvin', 'Karol G', 'Daddy Yankee', 'Rosalía', 'Maluma', 'Enrique Iglesias', 'Rauw Alejandro', 'Luis Fonsi'],
  korean: ['BTS', 'BLACKPINK', 'Jung Kook', 'IU', 'NewJeans', 'Stray Kids', 'TWICE', 'EXO', 'SEVENTEEN', 'aespa'],
  japanese: ['YOASOBI', 'Kenshi Yonezu', 'Ado', 'LiSA', 'Official HIGE DANdism', 'RADWIMPS', 'Fujii Kaze', 'Aimer', 'King Gnu', 'Eve'],
  french: ['Stromae', 'Indila', 'Aya Nakamura', 'Gims', 'Zaz', 'Angèle', 'Daft Punk', 'David Guetta', 'Louane', 'Soprano'],
  arabic: ['Amr Diab', 'Nancy Ajram', 'Elissa', 'Tamer Hosny', 'Sherine', 'Kadim Al Sahir', 'Fairouz', 'Saad Lamjarred', 'Hussain Al Jassmi', 'Assala'],
  portuguese: ['Anitta', 'Alok', 'Gusttavo Lima', 'Marília Mendonça', 'Luan Santana', 'Jão', 'Ludmilla', 'Ivete Sangalo', 'Henrique & Juliano', 'Zé Neto & Cristiano'],
  german: ['Rammstein', 'Apache 207', 'Cro', 'Kontra K', 'Robin Schulz', 'Zedd', 'Mark Forster', 'Helene Fischer', 'Capital Bra', 'Peter Fox'],
};

export const DEFAULT_MUSIC_SETTINGS = {
  artworkSource: 'jiosaavn', // 'jiosaavn' | 'itunes'
  preferredLanguage: 'hindi',
  defaultShuffle: false,
  defaultRepeat: 'off', // 'off' | 'all' | 'one'
  autoplayQueue: true,
  audioQuality: '320kbps', // '320kbps' | '160kbps' | '96kbps'
  miniPlayerMode: 'bar', // 'bar' | 'floating'
  lyricsFontSize: 'md', // 'sm' | 'md' | 'lg'
  lyricsAutoScroll: true,
  desktopCoverLyrics: true,
  preferItunesPreviewFallback: true,
};

/**
 * @typedef {Object} ArtworkSet
 * @property {string} small
 * @property {string} medium
 * @property {string} large
 * @property {'jiosaavn'|'itunes'|'fallback'} source
 */

/**
 * @typedef {Object} NormalizedArtistRef
 * @property {string} id
 * @property {string} name
 * @property {string} [image]
 * @property {string} [url]
 * @property {'jiosaavn'|'itunes'} provider
 */

/**
 * @typedef {Object} NormalizedSong
 * @property {string} id
 * @property {'jiosaavn'|'itunes'} provider
 * @property {string} [isrc]
 * @property {string} title
 * @property {string} subtitle
 * @property {string} albumId
 * @property {string} albumName
 * @property {string} primaryArtistsText
 * @property {NormalizedArtistRef[]} artists
 * @property {number} durationSec
 * @property {string} language
 * @property {string} releaseDate
 * @property {string} year
 * @property {string} genre
 * @property {string} label
 * @property {boolean} explicit
 * @property {boolean} hasLyrics
 * @property {string} image
 * @property {ArtworkSet} [artwork]
 * @property {string} streamUrl
 * @property {Record<string, string>} [streamUrlsByQuality]
 * @property {string} [itunesPreviewUrl]
 * @property {boolean} isPreviewOnly
 * @property {string} [itunesTrackId]
 * @property {string} [itunesTrackViewUrl]
 * @property {string} [permaUrl]
 * @property {number} [playCount]
 * @property {boolean} [rightsClearedDownload]
 * @property {string} [customMediaUrl]
 */
