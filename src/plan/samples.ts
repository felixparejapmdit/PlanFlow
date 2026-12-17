import type { Project } from '../layout/project.ts'

/** Plans from two 1921 house catalogues. Sources and licences are in docs/ASSETS.md. */
export const samples: Pick<Project, 'id' | 'name' | 'picture'>[] = [
  ['radford-bungalow', 'Three-bedroom bungalow'],
  ['radford-two-porches', 'House with two porches'],
  ['gordon-front-hall', 'Ground floor with front hall'],
  ['gordon-two-bedrooms', 'Small two-bedroom house'],
].map(([id, name]) => ({ id, name, picture: `${import.meta.env.BASE_URL}samples/${id}.jpg` }))
