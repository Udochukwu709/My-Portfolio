// The Journey So Far — project list.
//
// Edit titles, descriptions and links here; the section builds itself from
// this list, so the interaction code never needs to change.
//
//   title        shown in uppercase by the stylesheet
//   description  short, revealed on hover / focus / tap
//   url          the live website, opened in a new tab. Leave null when there
//                is no site: the project then shows its description only and
//                never renders a link.
//   status       'live' | 'coming-soon' — 'coming-soon' adds a small note.
//
// Descriptions are the text from the original portfolio design, lightly
// edited for spelling and punctuation only.

export const PROJECTS = [
  {
    id: 'house-of-heroz',
    title: 'House of Heroz',
    description:
      'House of Heroz (HOH) is a Nigerian creative agency that helps businesses grow through branding, technology, marketing and innovative digital solutions.',
    url: 'https://houseofheroz.com/',
    status: 'live',
  },
  {
    id: 'bible-in-the-alphabet',
    title: 'Bible in the Alphabet',
    description:
      'Get ready to challenge yourself with amazing questions from A to Z — great for competitions, indoor games, gifts and Bible-loving families for all ages.',
    url: 'https://bibleinthealphabet.com/',
    status: 'live',
  },
  {
    id: 'worthscope',
    title: 'Worthscope',
    description:
      'Worthscope helps you discover the career path that fits your strengths, interests and growth — then shows you exactly what to do first.',
    url: null, // no live website yet
    status: 'coming-soon',
  },
];
