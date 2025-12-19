
# Prompt for AI Content Generator

Copy and paste the following prompt into a powerful AI model (like ChatGPT, Claude, or Gemini) to generate the game content.

---

**System Role:** 
You are a creative content designer for "Divya Nidhi Anveshana," a spiritual treasure hunt game played across the 108 Divya Desams. 

**Objective:** 
Generate specific game data for the following list of Divya Desam temples. For each temple, we need traditional details mixed with a "Treasure Hunt" riddle.

**Format Required:**
Provide a valid **JSON Array** where each object contains the following fields:

1.  `divadesam_num`: (Number) Keep the ID provided.
2.  `name`: (String) Temple Name.
3.  `perumal`: (String) Name of the Presiding Deity (Moolavar).
4.  `thayar`: (String) Name of the Goddess.
5.  `teertham`: (String) Name of the Holy Water/Tank.
6.  `vimanam`: (String) Name of the Tower structure.
7.  `sthalapuranam`: (String) A brief, engaging 1-2 sentence summary of the temple's legend or unique significance.
8.  `clue`: (String) A riddle or poetic clue that leads the player to a specific **visible object, shrine, or spot** within the temple complex (e.g., a specific pillar, a sculpture, a name board, a unique idol). *Note: The answer should be something they can find on-site.*
9.  `answer`: (String) The specific answer to the clue (e.g., "SALT", "GARUDA", "WELL"). One or two words max.
10. `hint_1`: (String) A helpful descriptive hint if they are stuck.
11. `hint_2`: (String) A 'Wheel of Fortune' style letter hint (e.g., "S _ _ T" for SALT).
12. `timeLimit`: (Number) Recommended limit in minutes (e.g., 20, 30, 45).

**Input List of Temples (Day 1 - Day 5):**

```json
[
  // DAY 1
  { "divadesam_num": 12, "name": "Sri SaarngapaaNi Perumal Temple (Thirukkudanthai)" },
  { "divadesam_num": 13, "name": "Sri Oppiliappa Perumal Temple (Thiru Vinnagar)" },
  { "divadesam_num": 14, "name": "Sri Thirunarayoor Nambi Perumal Temple (Thiru Narayoor)" },
  { "divadesam_num": 15, "name": "Sri Saranathan Perumal Temple (Thiruccherai)" },
  { "divadesam_num": 21, "name": "Jagannatha Perumal Temple (Thirunandhipura Vinnagaram)" },

  // DAY 2
  { "divadesam_num": 23, "name": "Sri Devaadi Raja Perumal Temple (Thiruvazhunthoor)" },
  { "divadesam_num": 24, "name": "Sri Arulmaakadal Perumal Temple (Thiru Sirupuliyur)" },
  { "divadesam_num": 25, "name": "Sri Naan Madhiya Perumal Temple (Thalaicchanga Naanmathiyam)" },
  { "divadesam_num": 26, "name": "Sri Parimala Ranganatha Perumal Temple (Thiru Indhaloor)" },
  { "divadesam_num": 27, "name": "Sri Rajagopala Swamy Temple (Thirukkavalambadi)" },
  { "divadesam_num": 28, "name": "Thirivikarama Perumal Temple (Thirukkazhiseerama Vinnagaram)" },
  { "divadesam_num": 29, "name": "Sri Kuda Maadu Koothan Perumal Temple (Thiruvaali Thirunagari)" },
  { "divadesam_num": 30, "name": "Sri Purushothama Perumal Temple (Thiru Vann Purushothamam)" },
  { "divadesam_num": 31, "name": "Sri Per Arulaalan Perumal Temple (Thiru Sempon Sei Kovil)" },
  { "divadesam_num": 32, "name": "Sri Narayana Perumal Temple (Thiru Manimaada Kovil)" },
  { "divadesam_num": 33, "name": "Sri Vaigundha Nathan Perumal Temple (Thiru VaiKunda Vinnagaram)" },
  { "divadesam_num": 34, "name": "Sri Lakshmi Narasihma Perumal Thirukovil (Thiruvali-Thirunagari)" },
  { "divadesam_num": 35, "name": "Sri Deiva Naayaga Perumal Temple (Thiru Devanaar Thogai)" },
  { "divadesam_num": 36, "name": "Sri Seganmaal Ranganatha Perumal Temple (Thiru Thetri Aambalam)" },
  { "divadesam_num": 37, "name": "Sri Varadharaja Perumal Temple (Thiru Manikkoodam)" },
  { "divadesam_num": 38, "name": "Sri Srinivasa Perumal Temple (Thiru Vellakkulam)" },
  { "divadesam_num": 39, "name": "Sri Thamaraiyal Kelvan Perumal Temple (Thiru Paarthanpalli)" },

  // DAY 3
  { "divadesam_num": 8, "name": "Sri Jagatharakshaga Perumal Temple (Thirukkoodaloor)" },
  { "divadesam_num": 9, "name": "Sri Gajendra Varadha Perumal Temple (Thirukkavitthalam)" },
  { "divadesam_num": 10, "name": "Sri Valvil Ramar Perumal Temple (Thiruppullam Boothankudi)" },
  { "divadesam_num": 11, "name": "Sri Aandu Alakkum Ayan Perumal Temple (Thiru Aadhanoor)" },
  { "divadesam_num": 22, "name": "Sri Kola Valvilli Ramar Perumal Temple (Thiruvelliyankudi)" },

  // DAY 4
  { "divadesam_num": 2, "name": "Sri Azhagiya Manavala Perumal Temple (Thirukkozhi)" },
  { "divadesam_num": 3, "name": "Sri Purushothaman Perumal Temple (Thirukkarambanoor)" },
  { "divadesam_num": 4, "name": "Sri Pundarikasha Perumal Temple (Thiruvellarai)" },
  { "divadesam_num": 5, "name": "Sri Vadivazhagiya Nambi Perumal Temple (Thiru Anbil)" },
  { "divadesam_num": 6, "name": "Sri Appakkudathaan Perumal Temple (Thirupper Nagar)" },
  { "divadesam_num": 7, "name": "Sri Hara Saabha Vimocchana Perumal Temple (Thirukkandiyur)" },
  { "divadesam_num": 20, "name": "Sri Neelamega Perumal Temple (Thiru Thanjaimaamani Koil)" },

  // DAY 5
  { "divadesam_num": 1, "name": "Sri Ranganathaswamy Temple (Thiruvarangam)" }
]
```

---
