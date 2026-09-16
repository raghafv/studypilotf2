export type CompExam = {
  id: string;
  name: string;
  body: string;
  date: string;
  type: string;
  streams: string[];
  goals: string[];
  difficulty: number;
  tentative?: boolean;
  desc: string;
  syllabus: string;
  colleges: string;
  tips: string;
  difficultyNote: string;
};

export const COMP_EXAMS: CompExam[] = [

  /* ═══════════════════════════
     2026 — TENTATIVE DATES
  ═══════════════════════════ */

  // Olympiads (cycle runs Oct–Nov 2026)
  {id:'ioqm-26',name:'IOQM — Maths Olympiad',body:'HBCSE',date:'2026-10-26',type:'Olympiad',streams:['pcm','pcmb'],goals:['engineering','all'],
   difficulty:5,tentative:true,
   desc:'Indian Olympiad Qualifier in Mathematics. Pathway to IMO.',
   syllabus:'Number Theory, Combinatorics, Geometry, Algebra — creative problem-solving, no calculus.',
   colleges:'Olympiad medals recognised globally. IITs give direct admission to medalists.',
   tips:'Practice ISI/CMI problems and previous CRMO papers.',
   difficultyNote:'Extremely hard. Requires mathematical creativity beyond standard curriculum.'},

  {id:'ioqp-26',name:'IOQP — Physics Olympiad',body:'HBCSE',date:'2026-11-29',type:'Olympiad',streams:['pcm','pcmb'],goals:['engineering','all'],
   difficulty:5,tentative:true,
   desc:'Indian Olympiad Qualifier in Physics. Top performers represent India at IPhO.',
   syllabus:'Classical Mechanics, Electricity & Magnetism, Thermodynamics, Optics, Modern Physics.',
   colleges:'IPhO medal is a golden ticket for IIT and global university admissions.',
   tips:'H.C. Verma + Irodov are standard prep.',
   difficultyNote:'Very hard. Requires first-principles thinking, not just formulas.'},

  /* ═══════════════════════════
     2027 — TENTATIVE DATES
  ═══════════════════════════ */

  /* ── Engineering ── */
  {id:'jee-main',name:'JEE Main',body:'NTA',date:'2027-01-20',type:'Engineering',streams:['pcm','pcmb'],goals:['engineering'],
   difficulty:5,tentative:true,
   desc:'Paper 1 — Physics, Chemistry, Maths. Best of two sessions counts for JEE Advanced cutoff.',
   syllabus:'Physics: Mechanics, Thermodynamics, Electromagnetism, Optics, Modern Physics\nChemistry: Physical, Organic & Inorganic (NCERT Class 11 & 12)\nMaths: Algebra, Calculus, Coordinate Geometry, Trigonometry, Vectors & 3D',
   colleges:'NITs, IIITs, GFTIs — top picks: NIT Trichy, NIT Warangal, IIIT Hyderabad, BITS (via score)',
   tips:'180 questions, 3 hrs. No negative marking for numerical type. 90-percentile+ gets NIT.',
   difficultyNote:"One of India's hardest competitive exams. Consistent 10-12 months prep needed."},

  {id:'nid',name:'NID DAT',body:'NID',date:'2027-01-10',type:'Design',streams:['pcm','pcb','pcmb','commerce','humanities'],goals:['design'],
   difficulty:4,tentative:true,
   desc:'National Institute of Design Design Aptitude Test. For B.Des and M.Des programs.',
   syllabus:'No fixed syllabus — tests visual reasoning, spatial ability, observation, creativity, drawing.',
   colleges:'NID Ahmedabad, NID Bangalore, NID Jorhat, NID Amaravati',
   tips:'Portfolio and creativity test are key. No prior art background required but helps.',
   difficultyNote:'Unique. Tests innate creativity more than rote knowledge.'},

  {id:'nift',name:'NIFT Entrance',body:'NIFT',date:'2027-02-08',type:'Design',streams:['pcm','pcb','pcmb','commerce','humanities'],goals:['design'],
   difficulty:3,tentative:true,
   desc:'National Institute of Fashion Technology entrance for B.Des, B.FTech, M.Des.',
   syllabus:'Creative Ability Test (CAT): Drawing, colour, observation\nGeneral Ability Test (GAT): English, GK, Quant, Communication',
   colleges:'NIFT Delhi, NIFT Mumbai, NIFT Bangalore, NIFT Chennai, NIFT Kolkata — all 18 campuses',
   tips:'Start observing fashion, materials, textures. Practice freehand drawing. CAT score weighs more.',
   difficultyNote:'Creative aptitude focused. Different from conventional competitive exams.'},

  {id:'cbse-eng',name:'CBSE Board — English',body:'CBSE',date:'2027-02-24',type:'Board',streams:['pcm','pcb','pcmb','commerce','humanities'],goals:['engineering','medical','commerce','law','design','all'],
   difficulty:2,tentative:true,
   desc:'Class 12 English Core / English Elective Board Examination.',
   syllabus:'Reading Comprehension, Writing (Letters, Notices, Articles), Literature (Flamingo + Vistas), Grammar',
   colleges:'Required for all admissions. Good English score helps in CUET, CLAT, IPMAT.',
   tips:'Score 90+ is achievable with consistent practice.',
   difficultyNote:'Scoring subject. Consistent practice = 90+ marks.'},

  {id:'cbse-phy',name:'CBSE Board — Physics',body:'CBSE',date:'2027-03-04',type:'Board',streams:['pcm','pcb','pcmb'],goals:['engineering','medical','all'],
   difficulty:3,tentative:true,
   desc:'Class 12 Physics Board Examination.',
   syllabus:'Electrostatics, Current Electricity, Magnetism, EMI, Optics, Dual Nature, Atoms & Nuclei, Semiconductors',
   colleges:'Minimum 75% required for IIT/NIT admission via JEE.',
   tips:'Full NCERT + back questions. Derivations carry 5-7 marks each.',
   difficultyNote:'Moderate. Numerical + theory balance. NCERT derivations are non-negotiable.'},

  {id:'cbse-bio',name:'CBSE Board — Biology',body:'CBSE',date:'2027-03-14',type:'Board',streams:['pcb','pcmb'],goals:['medical','all'],
   difficulty:2,tentative:true,
   desc:'Class 12 Biology Board Examination.',
   syllabus:'Reproduction, Genetics & Evolution, Biology in Human Welfare, Biotechnology, Ecology',
   colleges:'Essential for NEET eligibility.',
   tips:'Read NCERT Biology like a novel — every line is important. Diagrams are scoring.',
   difficultyNote:'NCERT-heavy. Very scoring if NCERT is thoroughly read.'},

  {id:'cbse-math',name:'CBSE Board — Mathematics',body:'CBSE',date:'2027-03-16',type:'Board',streams:['pcm','pcmb'],goals:['engineering','commerce','all'],
   difficulty:3,tentative:true,
   desc:'Class 12 Mathematics Board Examination.',
   syllabus:'Relations & Functions, Matrices, Continuity & Differentiability, Integration, 3D Geometry, Probability',
   colleges:'Required for JEE eligibility. High Math score also helps CUET.',
   tips:'Score 90+ is very achievable. Integration + 3D Geometry are high-weight chapters.',
   difficultyNote:'Scoring if practiced regularly.'},

  {id:'cbse-chem',name:'CBSE Board — Chemistry',body:'CBSE',date:'2027-03-10',type:'Board',streams:['pcm','pcb','pcmb'],goals:['engineering','medical','all'],
   difficulty:3,tentative:true,
   desc:'Class 12 Chemistry Board Examination.',
   syllabus:'Solid State, Solutions, Electrochemistry, Chemical Kinetics, Organic Chemistry, Polymers, Biomolecules',
   colleges:'Required for JEE/NEET eligibility.',
   tips:'NCERT is everything for inorganic and most of organic.',
   difficultyNote:'Moderate-high. Organic chemistry needs regular revision.'},

  {id:'viteee',name:'VITEEE',body:'VIT',date:'2027-04-10',type:'Engineering',streams:['pcm','pcb','pcmb'],goals:['engineering'],
   difficulty:2,tentative:true,
   desc:'PCM/PCB + Aptitude + English. VIT Vellore, Chennai, Bhopal & AP campuses.',
   syllabus:'Physics, Chemistry, Maths or Biology + Aptitude & English at moderate level',
   colleges:'VIT Vellore, VIT Chennai, VIT Bhopal, VIT AP.',
   tips:'Rank under 5000 for CSE at Vellore. Relatively easier than JEE.',
   difficultyNote:'Easier than JEE/BITSAT. NCERT-level concepts mostly.'},

  {id:'srmjeee',name:'SRMJEEE',body:'SRM',date:'2027-04-14',type:'Engineering',streams:['pcm','pcmb'],goals:['engineering'],
   difficulty:2,tentative:true,
   desc:'SRM University entrance for B.Tech. Multiple campuses.',
   syllabus:'Physics, Chemistry, Maths at NCERT Class 11 & 12 level + Aptitude',
   colleges:'SRM Kattankulathur, SRM Ramapuram, SRM Delhi-NCR, SRM AP.',
   tips:'Rank under 10,000 for CSE at main campus.',
   difficultyNote:'Relatively easy. NCERT + basic aptitude is enough.'},

  {id:'mhtcet',name:'MHT CET',body:'Maharashtra',date:'2027-04-25',type:'Engineering',streams:['pcm','pcb','pcmb'],goals:['engineering','medical'],
   difficulty:3,tentative:true,
   desc:'Maharashtra state engineering & pharmacy entrance. PCM and PCB tracks.',
   syllabus:'Physics, Chemistry, Maths/Biology — Maharashtra state board Class 11 & 12',
   colleges:'COEP Pune, VJTI Mumbai, ICT Mumbai, government colleges across Maharashtra',
   tips:'Score 150/200 for top government colleges.',
   difficultyNote:'Moderate. Maharashtra state board students have an advantage.'},

  {id:'comedk',name:'COMEDK UGET',body:'COMEDK',date:'2027-05-08',type:'Engineering',streams:['pcm','pcmb'],goals:['engineering'],
   difficulty:3,tentative:true,
   desc:'Karnataka private engineering colleges. PCM-based. ~190 colleges.',
   syllabus:'Physics, Chemistry, Maths — Karnataka state board + NCERT Class 11 & 12',
   colleges:'RV College of Engineering, BMS College, MSRIT, PES University',
   tips:'Good option for Karnataka-based students. Score 130+ for good colleges.',
   difficultyNote:'Moderate difficulty. Easier than JEE.'},

  {id:'neet',name:'NEET UG',body:'NTA',date:'2027-05-04',type:'Medical',streams:['pcb','pcmb'],goals:['medical'],
   difficulty:5,tentative:true,
   desc:'Single national entrance for MBBS, BDS, BAMS, BHMS. Mandatory for all medical admissions.',
   syllabus:'Physics: Class 11 & 12 NCERT\nChemistry: Physical, Organic, Inorganic (NCERT strictly)\nBiology: Botany & Zoology — NCERT is the Bible',
   colleges:'AIIMS Delhi, JIPMER, Maulana Azad, top government medical colleges',
   tips:'720 max marks. AIIMS Delhi needs 715+. Government MBBS needs 600+.',
   difficultyNote:'Extremely competitive — 20 lakh students, ~1 lakh MBBS seats.'},

  {id:'clat',name:'CLAT',body:'NLU',date:'2027-05-11',type:'Law',streams:['commerce','humanities','pcm','pcb','pcmb'],goals:['law','engineering','medical','commerce','all'],
   difficulty:3,tentative:true,
   desc:'Common Law Admission Test for 22 National Law Universities. Open to all streams.',
   syllabus:'English Comprehension, Current Affairs & GK, Legal Reasoning, Logical Reasoning, Quantitative Techniques',
   colleges:'NLSIU Bangalore, NALSAR Hyderabad, NLU Delhi, NUJS Kolkata, NLU Jodhpur',
   tips:'Rank under 200 for NLSIU Bangalore. Strong GK and reading speed are key.',
   difficultyNote:'Moderate. Open to all streams.'},

  {id:'du-bcom',name:'CUET UG — B.Com / Economics',body:'NTA',date:'2027-05-12',type:'Commerce',streams:['commerce','humanities','pcm','pcb','pcmb'],goals:['commerce','all'],
   difficulty:3,tentative:true,
   desc:'Central University Common Entrance Test for B.Com, BA Economics at Delhi University and 200+ central universities.',
   syllabus:'Accountancy, Business Studies, Economics (Class 12) + English + General Test',
   colleges:'SRCC Delhi, Hindu College, Lady Shri Ram, Kirori Mal, Miranda House',
   tips:'SRCC requires near-perfect scores.',
   difficultyNote:'Moderate. Based on NCERT. Speed and accuracy matter.'},

  {id:'bitsat',name:'BITSAT',body:'BITS',date:'2027-05-15',type:'Engineering',streams:['pcm','pcmb'],goals:['engineering'],
   difficulty:4,tentative:true,
   desc:'PCM + English + Logical Reasoning. Online exam. BITS Pilani, Goa & Hyderabad.',
   syllabus:'Physics, Chemistry, Maths (JEE-level) + English Proficiency + Logical Reasoning',
   colleges:'BITS Pilani, BITS Goa, BITS Hyderabad.',
   tips:'Score 300+ for CS at Pilani. Speed matters — 150 Qs in 3 hrs.',
   difficultyNote:'Moderate-hard. Faster than JEE.'},

  {id:'ipmat',name:'IPMAT',body:'IIM Indore',date:'2027-05-18',type:'MBA',streams:['commerce','pcm','pcmb','humanities','pcb'],goals:['commerce','engineering','all'],
   difficulty:4,tentative:true,
   desc:'Integrated Programme in Management Admission Test — 5-year BA+MBA at IIM Indore & IIM Rohtak.',
   syllabus:'Quantitative Ability (Class 10-12 Maths)\nVerbal Ability (Reading Comprehension, Grammar)',
   colleges:'IIM Indore, IIM Rohtak — direct MBA from top IIMs after 5 years.',
   tips:'Only ~200 seats. Quant speed is critical.',
   difficultyNote:'Hard for a Class 12 exam. One of the best career tracks in India.'},

  {id:'jee-advanced',name:'JEE Advanced',body:'IIT',date:'2027-05-25',type:'Engineering',streams:['pcm','pcmb'],goals:['engineering'],
   difficulty:5,tentative:true,
   desc:'Top ~2.5 lakh JEE Main qualifiers only. Gateway to all 23 IITs. Two papers of 3 hours each.',
   syllabus:'Physics: In-depth Mechanics, Waves, Electricity & Magnetism, Modern Physics\nChemistry: Organic reactions, Coordination Chemistry, Electrochemistry\nMaths: Complex Numbers, Probability, Matrices, advanced Calculus',
   colleges:'All 23 IITs — IIT Bombay, IIT Delhi, IIT Madras, IIT Kanpur, IIT Kharagpur, IIT Roorkee',
   tips:'Rank under 1000 = CS at top 5 IITs. Rank under 5000 = any branch at a good IIT.',
   difficultyNote:"Hardest UG entrance in India. Past papers from 2000+ are the best prep material."},

  {id:'aiims',name:'AIIMS MBBS',body:'AIIMS',date:'2027-05-28',type:'Medical',streams:['pcb','pcmb'],goals:['medical'],
   difficulty:5,tentative:true,
   desc:'Separate entrance for 7 AIIMS institutes. Top medical education in India.',
   syllabus:'Same as NEET — Physics, Chemistry, Biology (NCERT Class 11 & 12) + GK + Aptitude',
   colleges:'AIIMS Delhi, AIIMS Jodhpur, AIIMS Bhopal, AIIMS Bhubaneswar, AIIMS Rishikesh',
   tips:'Only ~800 seats across all AIIMS. Need near-perfect Biology + strong Physics.',
   difficultyNote:'Hardest medical entrance. Delhi AIIMS admission is a once-in-a-generation achievement.'},

  {id:'wbjee',name:'WBJEE',body:'WBJEEB',date:'2027-04-27',type:'Engineering',streams:['pcm','pcmb'],goals:['engineering'],
   difficulty:3,tentative:true,
   desc:'West Bengal Joint Entrance — PCM. For government & private engineering colleges in WB.',
   syllabus:'Physics, Chemistry, Maths — WBCHSE Class 11 & 12 syllabus',
   colleges:'Jadavpur University, IIEST Shibpur, MAKAUT-affiliated colleges',
   tips:'Jadavpur University CSE is top-tier. Score 180+ for good options.',
   difficultyNote:'Moderate difficulty. Jadavpur Engineering is a fantastic achievement.'},

  {id:'cat',name:'CAT',body:'IIMs',date:'2027-11-28',type:'MBA',streams:['commerce','humanities','pcm','pcb','pcmb'],goals:['commerce'],
   difficulty:5,tentative:true,
   desc:'Common Admission Test for MBA/PGDM at IIMs. Only for graduates — plan ahead.',
   syllabus:'Verbal Ability & Reading Comprehension\nData Interpretation & Logical Reasoning\nQuantitative Aptitude',
   colleges:'IIM Ahmedabad, IIM Bangalore, IIM Calcutta, IIM Lucknow, IIM Kozhikode',
   tips:'99 percentile+ for IIM-ABC. Any graduate can apply.',
   difficultyNote:'Very hard. Needs 6-12 months dedicated prep.'},

  /* ═══════════════════════════
     2028 — TENTATIVE DATES
  ═══════════════════════════ */

  {id:'jee-main-28',name:'JEE Main',body:'NTA',date:'2028-01-20',type:'Engineering',streams:['pcm','pcmb'],goals:['engineering'],
   difficulty:5,tentative:true,
   desc:'Paper 1 — Physics, Chemistry, Maths. Best of two sessions counts for JEE Advanced cutoff.',
   syllabus:'Physics: Mechanics, Thermodynamics, Electromagnetism, Optics, Modern Physics\nChemistry: Physical, Organic & Inorganic (NCERT Class 11 & 12)\nMaths: Algebra, Calculus, Coordinate Geometry, Trigonometry, Vectors & 3D',
   colleges:'NITs, IIITs, GFTIs — top picks: NIT Trichy, NIT Warangal, IIIT Hyderabad, BITS (via score)',
   tips:'180 questions, 3 hrs. No negative marking for numerical type. 90-percentile+ gets NIT.',
   difficultyNote:"One of India's hardest competitive exams."},

  {id:'neet-28',name:'NEET UG',body:'NTA',date:'2028-05-05',type:'Medical',streams:['pcb','pcmb'],goals:['medical'],
   difficulty:5,tentative:true,
   desc:'Single national entrance for MBBS, BDS, BAMS, BHMS. Mandatory for all medical admissions.',
   syllabus:'Physics + Chemistry + Biology (NCERT Class 11 & 12)',
   colleges:'AIIMS Delhi, JIPMER, top government medical colleges',
   tips:'720 max marks. Biology NCERT is everything.',
   difficultyNote:'Extremely competitive.'},

  {id:'bitsat-28',name:'BITSAT',body:'BITS',date:'2028-05-15',type:'Engineering',streams:['pcm','pcmb'],goals:['engineering'],
   difficulty:4,tentative:true,
   desc:'PCM + English + Logical Reasoning. BITS Pilani, Goa & Hyderabad.',
   syllabus:'Physics, Chemistry, Maths (JEE-level) + English + Logical Reasoning',
   colleges:'BITS Pilani, BITS Goa, BITS Hyderabad.',
   tips:'Score 300+ for CS at Pilani. Speed matters.',
   difficultyNote:'Moderate-hard.'},

  {id:'jee-adv-28',name:'JEE Advanced',body:'IIT',date:'2028-05-26',type:'Engineering',streams:['pcm','pcmb'],goals:['engineering'],
   difficulty:5,tentative:true,
   desc:'Top ~2.5 lakh JEE Main qualifiers only. Gateway to all 23 IITs.',
   syllabus:'Physics, Chemistry, Maths — deep conceptual problems beyond NCERT',
   colleges:'All 23 IITs',
   tips:'Rank under 1000 = CS at top 5 IITs.',
   difficultyNote:"Hardest UG entrance in India."},

  {id:'clat-28',name:'CLAT',body:'NLU',date:'2028-05-11',type:'Law',streams:['commerce','humanities','pcm','pcb','pcmb'],goals:['law','engineering','medical','commerce','all'],
   difficulty:3,tentative:true,
   desc:'Common Law Admission Test for 22 National Law Universities. Open to all streams.',
   syllabus:'English, GK, Legal Reasoning, Logical Reasoning, Quantitative Techniques',
   colleges:'NLSIU Bangalore, NALSAR Hyderabad, NLU Delhi, NUJS Kolkata',
   tips:'Strong GK and reading speed are key.',
   difficultyNote:'Moderate. Open to all streams.'},

  {id:'ipmat-28',name:'IPMAT',body:'IIM Indore',date:'2028-05-18',type:'MBA',streams:['commerce','pcm','pcmb','humanities','pcb'],goals:['commerce','engineering','all'],
   difficulty:4,tentative:true,
   desc:'5-year BA+MBA at IIM Indore & IIM Rohtak.',
   syllabus:'Quantitative Ability + Verbal Ability',
   colleges:'IIM Indore, IIM Rohtak.',
   tips:'~200 seats. Quant speed critical.',
   difficultyNote:'Hard for a Class 12 exam.'},

  {id:'cat-28',name:'CAT',body:'IIMs',date:'2028-11-28',type:'MBA',streams:['commerce','humanities','pcm','pcb','pcmb'],goals:['commerce'],
   difficulty:5,tentative:true,
   desc:'MBA/PGDM at IIMs. Only for graduates.',
   syllabus:'VARC, DILR, Quantitative Aptitude',
   colleges:'IIM Ahmedabad, IIM Bangalore, IIM Calcutta, IIM Lucknow',
   tips:'99 percentile+ for IIM-ABC.',
   difficultyNote:'Very hard. Needs dedicated prep.'},

  {id:'ioqm-28',name:'IOQM — Maths Olympiad',body:'HBCSE',date:'2028-10-26',type:'Olympiad',streams:['pcm','pcmb'],goals:['engineering','all'],
   difficulty:5,tentative:true,
   desc:'Indian Olympiad Qualifier in Mathematics. Pathway to IMO.',
   syllabus:'Number Theory, Combinatorics, Geometry, Algebra.',
   colleges:'Olympiad medals recognised globally.',
   tips:'Practice ISI/CMI problems and previous CRMO papers.',
   difficultyNote:'Extremely hard.'},

];
