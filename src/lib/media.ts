export const ACADEMY_ASSETS = {
  authHero: '/src/assets/images/auth_hero_academy_1797669503038.jpg',
  bannerBlue: '/src/assets/images/academy_banner_blue_1797669504752.jpg',
  courses: [
    {
      label: 'Mathematics',
      url: '/src/assets/images/course_mathematics_1797669501672.jpg',
    },
    {
      label: 'Physics',
      url: '/src/assets/images/course_physics_1797669504100.jpg',
    },
    {
      label: 'Computer Science',
      url: '/src/assets/images/course_computer_science_1797669503133.jpg',
    },
    {
      label: 'Chemistry',
      url: '/src/assets/images/course_chemistry_1797669504552.jpg',
    },
  ],
} as const;

export function pickDefaultThumbnail(subject: string): string {
  const lower = subject.toLowerCase();
  if (lower.includes('math') || lower.includes('calc') || lower.includes('algebra') || lower.includes('geom')) {
    return ACADEMY_ASSETS.courses[0].url;
  }
  if (lower.includes('phys') || lower.includes('optic') || lower.includes('mech')) {
    return ACADEMY_ASSETS.courses[1].url;
  }
  if (lower.includes('comp') || lower.includes('code') || lower.includes('program') || lower.includes('cs')) {
    return ACADEMY_ASSETS.courses[2].url;
  }
  if (lower.includes('chem') || lower.includes('bio') || lower.includes('sci')) {
    return ACADEMY_ASSETS.courses[3].url;
  }
  return ACADEMY_ASSETS.courses[0].url;
}
