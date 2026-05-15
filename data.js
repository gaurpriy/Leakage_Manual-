const CURRENT_YEAR = 2025;

const VEHICLE_CLASSES = {
  "M/CYCLE/SCOOTER(2WN)":{ label:"Motorcycle/Scooter (Non-Transport)", cat:"2W",     gvw:false, seating:false },
  "M/CYCLE/SCOOTER(2WT)":{ label:"Motorcycle/Scooter (Transport)",     cat:"2W",     gvw:false, seating:false },
  "3WT":                  { label:"Three-Wheeler (Transport/Auto)",     cat:"3W",     gvw:false, seating:true  },
  "3WN":                  { label:"Three-Wheeler (Non-Transport)",      cat:"3W",     gvw:false, seating:false },
  "LMV":                  { label:"Light Motor Vehicle (Private Car)",  cat:"4W",     gvw:false, seating:true  },
  "LMV-TR":               { label:"LMV Transport (Taxi/Cab)",           cat:"4W",     gvw:false, seating:true  },
  "LGV":                  { label:"Light Goods Vehicle (<7.5T GVW)",    cat:"CV",     gvw:true,  seating:false },
  "MGV":                  { label:"Medium Goods Vehicle (7.5-12T)",     cat:"CV",     gvw:true,  seating:false },
  "HGV":                  { label:"Heavy Goods Vehicle (>12T GVW)",     cat:"CV",     gvw:true,  seating:false },
  "HTV":                  { label:"Heavy Transport Vehicle",            cat:"CV",     gvw:true,  seating:false },
  "LPV":                  { label:"Light Passenger Vehicle (<13 seats)","cat":"BUS",  gvw:false, seating:true  },
  "MPV":                  { label:"Medium Passenger Vehicle (13-30)",   cat:"BUS",    gvw:false, seating:true  },
  "HPV":                  { label:"Heavy Passenger Vehicle / Bus",      cat:"BUS",    gvw:false, seating:true  },
  "SCHOOL BUS":           { label:"School Bus",                         cat:"BUS",    gvw:false, seating:true  },
  "TRACTOR":              { label:"Agricultural Tractor",               cat:"TRACTOR",gvw:false, seating:false },
  "CEV":                  { label:"Construction Equipment Vehicle",     cat:"CEV",    gvw:true,  seating:false },
  "AMBULANCE":            { label:"Ambulance",                          cat:"SPECIAL",gvw:false, seating:true  },
};

const SOURCE_RISK = {
  "agent_established":{ label:"Agent — Established (3+ yrs)", score:35, level:"LOW",    pct:4.2,  rationale:"Established agents have track records. Lower deliberate misrepresentation. Still monitor IDV and class."    },
  "agent_new":        { label:"Agent — New (<1 year)",         score:65, level:"MEDIUM", pct:11.8, rationale:"New agents often unfamiliar with correct classification. Higher error rate, not always deliberate."         },
  "agent_flagged":    { label:"Agent — Previously Flagged",    score:88, level:"HIGH",   pct:22.4, rationale:"Agent has prior cancellations or corrections on record. All submissions need heightened scrutiny."          },
  "direct_online":    { label:"Direct — Online Self-Service",  score:28, level:"LOW",    pct:3.1,  rationale:"Customer fills form directly. No agent-induced fraud risk. Errors usually honest mistakes."               },
  "direct_branch":    { label:"Direct — Branch Walk-In",       score:22, level:"LOW",    pct:1.8,  rationale:"Branch staff verify in person. Lowest leakage risk across all sources."                                   },
  "broker":           { label:"Broker / Aggregator",           score:52, level:"MEDIUM", pct:8.6,  rationale:"Brokers optimise for competitive premium. IDV may be understated. NCB manipulation more common."          },
  "bancassurance":    { label:"Bancassurance (Bank Partner)",  score:30, level:"LOW",    pct:4.5,  rationale:"Bank-sourced policies go through KYC. Lower fraud but occasional IDV mismatches on used vehicle loans."   },
};

const VAHAN_DB = {
  "MH12AB1234":{ vehicleClass:"LMV",                   year:2020, transfers:0, owner:"Rahul Sharma",      model:"Maruti Swift VXI",         ex:600000,  fuel:"Petrol", cc:1197, color:"White",        seats:5,  gvw:null,  hypo:false, fitness:null,         puc:true,  challans:0 },
  "MH14CD5678":{ vehicleClass:"M/CYCLE/SCOOTER(2WN)",  year:2019, transfers:1, owner:"Priya Mehta",       model:"Honda Activa 6G",           ex:75000,   fuel:"Petrol", cc:109,  color:"Midnight Blue", seats:2,  gvw:null,  hypo:false, fitness:null,         puc:true,  challans:1 },
  "MH01EF9999":{ vehicleClass:"M/CYCLE/SCOOTER(2WN)",  year:2021, transfers:0, owner:"Amit Verma",        model:"Bajaj Pulsar 150",          ex:110000,  fuel:"Petrol", cc:149,  color:"Black",         seats:2,  gvw:null,  hypo:false, fitness:null,         puc:true,  challans:0 },
  "MH04GH2222":{ vehicleClass:"LMV",                   year:2018, transfers:2, owner:"Sunita Rao",        model:"Hyundai i20 Sportz",        ex:850000,  fuel:"Petrol", cc:1197, color:"Red",           seats:5,  gvw:null,  hypo:false, fitness:null,         puc:false, challans:3 },
  "MH02IJ3333":{ vehicleClass:"LGV",                   year:2022, transfers:0, owner:"Rajesh Kumar",      model:"Tata Ace Gold",             ex:500000,  fuel:"Diesel", cc:702,  color:"Yellow",        seats:2,  gvw:1600,  hypo:true,  fitness:"2027-04-20", puc:true,  challans:0 },
  "MH09KL4444":{ vehicleClass:"LMV",                   year:2017, transfers:0, owner:"Deepak Joshi",      model:"Honda City ZX",             ex:1200000, fuel:"Petrol", cc:1498, color:"Silver",        seats:5,  gvw:null,  hypo:false, fitness:null,         puc:true,  challans:2 },
  "MH11MN5555":{ vehicleClass:"M/CYCLE/SCOOTER(2WN)",  year:2023, transfers:0, owner:"Kavita Singh",      model:"TVS Jupiter",               ex:80000,   fuel:"Petrol", cc:109,  color:"White",         seats:2,  gvw:null,  hypo:false, fitness:null,         puc:true,  challans:0 },
  "MH07PQ6666":{ vehicleClass:"M/CYCLE/SCOOTER(2WN)",  year:2020, transfers:0, owner:"Arun Nair",         model:"Royal Enfield Classic 350", ex:185000,  fuel:"Petrol", cc:349,  color:"Gunmetal Grey", seats:2,  gvw:null,  hypo:false, fitness:null,         puc:true,  challans:0 },
  "MH03RS7777":{ vehicleClass:"LMV",                   year:2022, transfers:0, owner:"Meena Patel",       model:"Tata Nexon XZ+",            ex:1100000, fuel:"Petrol", cc:1199, color:"Flame Red",     seats:5,  gvw:null,  hypo:true,  fitness:null,         puc:true,  challans:0 },
  "MH05TU8888":{ vehicleClass:"LMV",                   year:2016, transfers:3, owner:"Vikram Shah",       model:"Maruti Dzire VXI",          ex:720000,  fuel:"Petrol", cc:1197, color:"Brown",         seats:5,  gvw:null,  hypo:false, fitness:null,         puc:false, challans:5 },
  "MH06VW9999":{ vehicleClass:"HGV",                   year:2021, transfers:0, owner:"Suresh Transport",  model:"Tata LPT 2518",             ex:2800000, fuel:"Diesel", cc:5675, color:"Blue",          seats:2,  gvw:25000, hypo:true,  fitness:"2026-03-15", puc:true,  challans:1 },
  "MH08XY1111":{ vehicleClass:"HPV",                   year:2020, transfers:0, owner:"City Transport Ltd",model:"Volvo B7R Bus",             ex:4500000, fuel:"Diesel", cc:6700, color:"White",         seats:45, gvw:null,  hypo:true,  fitness:"2025-12-01", puc:true,  challans:0 },
};

const MARKET_DB = {
  "Maruti Swift VXI-2020":520000, "Honda Activa 6G-2019":52000, "Bajaj Pulsar 150-2021":85000,
  "Hyundai i20 Sportz-2018":580000, "Tata Ace Gold-2022":420000, "Honda City ZX-2017":650000,
  "TVS Jupiter-2023":72000, "Royal Enfield Classic 350-2020":160000, "Tata Nexon XZ+-2022":920000,
  "Maruti Dzire VXI-2016":280000, "Tata LPT 2518-2021":2100000, "Volvo B7R Bus-2020":3200000,
};

const AGENTS = {
  AGT001:{ name:"Mohan Patel",   err:0.04, sourceType:"agent_established", region:"Mumbai Central" },
  AGT002:{ name:"Sanjay Dubey",  err:0.22, sourceType:"agent_flagged",     region:"Pune"           },
  AGT003:{ name:"Leela Nair",    err:0.08, sourceType:"agent_established", region:"Thane"          },
  AGT004:{ name:"Vikram Tiwari", err:0.18, sourceType:"agent_flagged",     region:"Nagpur"         },
  AGT005:{ name:"Anita Desai",   err:0.03, sourceType:"agent_established", region:"Mumbai Western" },
  AGT006:{ name:"Ravi Menon",    err:0.11, sourceType:"agent_new",         region:"Nashik"         },
};

const IRDAI_DEP = { 0:0.05, 1:0.15, 2:0.20, 3:0.30, 4:0.40, 5:0.50 };

const DEFAULTS = {
  idvThresh:100000, idvDev:20, agentErr:15,
  yomDelta:1, sourceRiskBlock:70, gvwDevPct:15, seatingDev:2,
};

// Demo cases
const DEMO_CASES = [
  { id:"POL-2025-001", scenario:"Clean Policy",                  description:"First-hand LMV, honest IDV, clean agent, zero flags",               tag:"Auto-Approve",              applicant:"Rahul Sharma",      source:"direct_online",    agent:"AGT001", reg:"MH12AB1234", cls:"LMV",                  yom:2020, idv:480000,  ncb:20, iib:"none", declSeats:5,  declGVW:null  },
  { id:"POL-2025-002", scenario:"Second-Hand 2W",                description:"Honda Activa with 1 previous owner — Trigger 1 fires",              tag:"Manual Review (Trigger 1)", applicant:"Priya Mehta",       source:"agent_established", agent:"AGT003", reg:"MH14CD5678", cls:"M/CYCLE/SCOOTER(2WN)", yom:2019, idv:70000,   ncb:0,  iib:"none", declSeats:2,  declGVW:null  },
  { id:"POL-2025-003", scenario:"Low IDV — Auto Approve",        description:"TVS Jupiter, IDV ₹72K below ₹1L threshold — no Vahan query needed", tag:"Auto-Approve (no checks)",  applicant:"Kavita Singh",      source:"direct_online",    agent:"AGT005", reg:"MH11MN5555", cls:"M/CYCLE/SCOOTER(2WN)", yom:2023, idv:72000,   ncb:0,  iib:"none", declSeats:2,  declGVW:null  },
  { id:"POL-2025-004", scenario:"IDV Inflation",                 description:"Bajaj Pulsar IDV declared ₹1.05L — IRDAI value is ₹66K (+59%)",     tag:"Manual Review (IDV flag)",  applicant:"Amit Verma",        source:"broker",           agent:"AGT001", reg:"MH01EF9999", cls:"M/CYCLE/SCOOTER(2WN)", yom:2021, idv:105000,  ncb:0,  iib:"none", declSeats:2,  declGVW:null  },
  { id:"POL-2025-005", scenario:"Class Mismatch — CV as LMV",   description:"Tata Ace (LGV/Goods) declared as Private Car (LMV)",                 tag:"Manual Review (class)",     applicant:"Rajesh Kumar",      source:"agent_flagged",    agent:"AGT002", reg:"MH02IJ3333", cls:"LMV",                  yom:2022, idv:410000,  ncb:0,  iib:"none", declSeats:5,  declGVW:null  },
  { id:"POL-2025-006", scenario:"NCB Fraud",                     description:"Claims 35% NCB but IIB shows claim in 2023",                        tag:"Manual Review (NCB)",       applicant:"Deepak Joshi",      source:"agent_established", agent:"AGT003", reg:"MH09KL4444", cls:"LMV",                  yom:2017, idv:900000,  ncb:35, iib:"2023", declSeats:5,  declGVW:null  },
  { id:"POL-2025-007", scenario:"Multiple Flags — HOLD",         description:"Wrong YOM + IDV inflated + NCB fraud + high-risk agent",             tag:"HOLD (3+ flags)",           applicant:"Sunita Rao",        source:"agent_flagged",    agent:"AGT004", reg:"MH04GH2222", cls:"LMV",                  yom:2020, idv:850000,  ncb:25, iib:"2021", declSeats:5,  declGVW:null  },
  { id:"POL-2025-008", scenario:"HGV — GVW Mismatch",           description:"Heavy truck declared at lower GVW than Vahan record",               tag:"Manual Review (GVW)",       applicant:"Suresh Transport",  source:"broker",           agent:"AGT006", reg:"MH06VW9999", cls:"HGV",                  yom:2021, idv:2200000, ncb:0,  iib:"none", declSeats:2,  declGVW:18000 },
  { id:"POL-2025-009", scenario:"Bus — Seating Mismatch",       description:"Bus declared with 35 seats but Vahan shows 45",                     tag:"Manual Review (seating)",   applicant:"City Transport Ltd",source:"bancassurance",    agent:"AGT001", reg:"MH08XY1111", cls:"HPV",                  yom:2020, idv:3200000, ncb:0,  iib:"none", declSeats:35, declGVW:null  },
  { id:"POL-2025-010", scenario:"Flagged Source + High Risk",    description:"High-risk agent source + agent error rate + expired PUC",           tag:"Manual Review",             applicant:"Vikram Shah",       source:"agent_flagged",    agent:"AGT002", reg:"MH05TU8888", cls:"LMV",                  yom:2016, idv:350000,  ncb:0,  iib:"none", declSeats:5,  declGVW:null  },
];
