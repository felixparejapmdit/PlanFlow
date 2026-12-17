import { emptyLayout, type Project } from '../layout/project.ts'

const blank = { layout: emptyLayout, earlier: [], message: '' }

/** Plans from two 1921 house catalogues. Sources and licences are in docs/ASSETS.md. */
export const samples: Project[] = [
  ['radford-bungalow', 'Three-bedroom bungalow'],
  ['radford-two-porches', 'House with two porches'],
  ['gordon-front-hall', 'Ground floor with front hall'],
  ['gordon-two-bedrooms', 'Small two-bedroom house'],
].map(([id, name]) => ({ ...blank, id, name, picture: `${import.meta.env.BASE_URL}samples/${id}.jpg` }))
