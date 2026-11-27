/**
 * UNMUTE demo seed — idempotent.
 *
 * Runs on container start (docker/entrypoint.sh) and seeds the sample exam,
 * lessons and practice questions ONLY when the database is empty, so a
 * returning volume keeps its real data. Uses the `pg` package that the app
 * already depends on — no extra installation needed.
 *
 * Safe to run manually:  node scripts/seed.js
 */
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

// Load .env as a fallback so `node scripts/seed.js` works locally without
// shell exports. Real environment variables always take precedence.
function loadLocalEnv() {
  try {
    const raw = fs.readFileSync(path.join(__dirname, "..", ".env"), "utf8");
    for (const line of raw.split("\n")) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m && !(m[1] in process.env)) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      }
    }
  } catch {
    /* no .env — fine, DATABASE_URL may be exported or unset */
  }
}
loadLocalEnv();

const SEED_SQL = `
BEGIN;

INSERT INTO exams (id, title, subject, instructions, duration_minutes, access_code, status)
VALUES (gen_random_uuid(), 'Science — Sound and Light (Class 7)', 'Science',
 'Listen to each question carefully. Tap the orange microphone and speak your answer, or type it. You can edit your answer before submitting. Your work is saved automatically, so there is no need to rush.',
 30, 'SPEAK1', 'active')
ON CONFLICT (access_code) DO NOTHING;

INSERT INTO questions (exam_id, order_index, text, marks)
SELECT id, 0, 'Explain how sound reaches your ears when a drum is beaten. Name each step of the journey, in the order it happens.', 10
FROM exams WHERE access_code = 'SPEAK1';
INSERT INTO questions (exam_id, order_index, text, marks)
SELECT id, 1, 'Why do we see the flash of lightning before we hear the thunder? Explain in your own words, comparing light and sound.', 10
FROM exams WHERE access_code = 'SPEAK1';
INSERT INTO questions (exam_id, order_index, text, marks)
SELECT id, 2, 'Describe three ways light can change when it meets an object. Give one everyday example for each way you describe.', 15
FROM exams WHERE access_code = 'SPEAK1';
INSERT INTO questions (exam_id, order_index, text, marks)
SELECT id, 3, 'A student sees a rainbow after a summer rain. Explain what conditions are needed for a rainbow to form and what happens to the sunlight inside raindrops.', 15
FROM exams WHERE access_code = 'SPEAK1';

INSERT INTO lessons (id, title, subject, grade_band, content, status) VALUES
(gen_random_uuid(), 'Why Plants Need Water', 'Science', 'Grades 6-8',
 'Plants need water for many reasons, but the most important is that water is the plant''s way of moving things around, just like blood moves around our body.

When water enters the roots, it travels up through tiny pipes inside the stem and reaches the leaves. This water carries dissolved minerals from the soil, which the plant uses to grow strong.

Water is also a key ingredient in photosynthesis. In the leaves, plants take in sunlight and carbon dioxide from the air, and along with water, they make their own food and release the oxygen we breathe.

Plants also lose water on purpose. Tiny pores on the leaves open and let water out as vapour. This cool, flowing movement pulls more fresh water up from the roots, keeping the whole plant supplied.

If a plant does not get enough water, its cells soften and it wilts. This is not just cosmetic - wilting means the plant cannot carry nutrients or make food properly.

Think about this: a potted plant in your home leans towards the window. Water moves through the plant - so why do you think light is important for where the plant grows?','published'),
(gen_random_uuid(), 'Fractions in Everyday Life', 'Mathematics', 'Grades 6-8',
 'A fraction is a way of talking about parts of a whole. When you share a roti among four people, each person gets one fourth of it. The number on top, the numerator, tells you how many parts you have. The number below, the denominator, tells you how many equal parts the whole was divided into.

Equivalent fractions are different words for the same amount. Half a roti and two quarters of a roti are the same amount of food. Multiply or divide the top and bottom by the same number and the fraction''s value does not change.

When we add fractions, the parts must be the same size. Half a roti plus a quarter of a roti is not seven - it is three quarters. Convert different fractions to the same denominator first, then add the tops.

Multiplying a fraction by a whole number is repeated addition. Two times one half means one half plus one half, which is a whole. This is why a recipe that serves two uses two times the amount of each ingredient.

Fractions appear everywhere: in recipes, in cutting cloth for clothes, in splitting bills, and in maps where one centimetre might be one quarter of a kilometre.

Think about this: if you eat three eighths of a cake and your friend eats one quarter, who ate more? Work it out using the idea of same-size parts.','published'),
(gen_random_uuid(), 'How a Panchayat Works', 'Social Studies', 'Grades 6-8',
 'The smallest unit of local government in India is the Gram Panchayat. Every village has one, and it is where most everyday decisions about village life are actually made.

The members of the Panchayat, called Ward Members, are not appointed - they are directly elected by the people of the village. One seat in every Panchayat is reserved for a woman, and seats are also reserved for people from Scheduled Castes and Scheduled Tribes.

Every six months or so, the Panchayat holds a meeting called the Gram Sabha, and this is the most important one. The Gram Sabha is the whole village: every adult voter can attend, speak, and ask questions about how the village money is being spent.

The Panchayat handles things like maintaining village roads and water supplies, managing the primary school building, keeping the village clean, and issuing certificates that residents need for many official things.

The Panchayat Pradhan, or Sarpanch, is elected by the Panchayat members themselves. The Sarpanch chairs meetings and leads the work, but big decisions are taken by discussion and vote with the whole group.

The system of Panchayati Raj was given constitutional strength in 1993, when the 73rd Amendment was passed. It made village self-government a fundamental part of how India is run.

Think about this: if your village''s water pump breaks on a Sunday, who would you go to first, and what would happen at the next Gram Sabha meeting?','published');

INSERT INTO practice_questions (id, lesson_id, text, options, correct_index, explanation)
SELECT gen_random_uuid(), id, 'Which part of a plant takes water in from the soil?',
 '["Leaves","Roots","Stem","Flowers"]', 1,
 'Roots are the plant''s drink nozzles. They take in water and dissolved minerals from the soil.'
FROM lessons WHERE title = 'Why Plants Need Water';

INSERT INTO practice_questions (id, lesson_id, text, options, correct_index, explanation)
SELECT gen_random_uuid(), id, 'In the fraction 3/4, what is the 3 called?',
 '["The denominator","The numerator","The whole","The remainder"]', 1,
 'The numerator (top) counts the parts you have; the denominator (bottom) says how many equal parts make the whole.'
FROM lessons WHERE title = 'Fractions in Everyday Life';

INSERT INTO practice_questions (id, lesson_id, text, options, correct_index, explanation)
SELECT gen_random_uuid(), id, 'Which two fractions add up to one whole roti?',
 '["1/2 and 1/3","1/4 and 1/4","1/2 and 1/2","1/3 and 1/4"]', 2,
 'Half a roti plus half a roti is the entire roti. Adding the tops (1+1) over 2 gives 2/2, which is 1.'
FROM lessons WHERE title = 'Fractions in Everyday Life';

INSERT INTO practice_questions (id, lesson_id, text, options, correct_index, explanation)
SELECT gen_random_uuid(), id, 'Who elects the Ward Members of a Gram Panchayat?',
 '["The District Collector","The Sarpanch","The villagers, by direct vote","The Block Development Officer"]', 2,
 'Panchayat members are directly elected by the people of the village - this is local self-government in action.'
FROM lessons WHERE title = 'How a Panchayat Works';

INSERT INTO practice_questions (id, lesson_id, text, options, correct_index, explanation)
SELECT gen_random_uuid(), id, 'The meeting in which all adult villagers can speak and ask questions is called the?',
 '["Maha Sabha","Gram Sabha","Village Court","Panch Samiti"]', 1,
 'The Gram Sabha is the whole village assembled - every adult voter may attend and question how money is spent.'
FROM lessons WHERE title = 'How a Panchayat Works';

INSERT INTO practice_questions (id, text, options, correct_index, explanation)
VALUES (gen_random_uuid(),
 'When you speak, what happens first?',
 '["Air from your lungs makes your voice box vibrate","Your ears send sound to the brain","The eardrum closes","Sound only travels through your bones"]', 0,
 'Speech begins with your lungs pushing air past the vocal cords in your voice box, which vibrate and create sound waves.');

COMMIT;
`;

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log("[seed] DATABASE_URL not set — skipping seed.");
    return;
  }
  const pool = new Pool({ connectionString: url });
  try {
    const { rows } = await pool.query(
      `SELECT (SELECT count(*) FROM exams) + (SELECT count(*) FROM lessons) AS n`
    );
    if (Number(rows[0].n) > 0) {
      console.log("[seed] Data already present — skipping seed.");
      return;
    }
    await pool.query(SEED_SQL);
    console.log(
      "[seed] Seeded sample exam (access code SPEAK1), 3 lessons, 6 practice questions."
    );
  } catch (err) {
    console.error("[seed] Seed failed (non-fatal):", err.message);
  } finally {
    await pool.end();
  }
}

main();
