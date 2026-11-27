/**
 * Dados do autor — ÚNICO lugar para editar (aparecem no rodapé e na página Sobre).
 *
 * ATENÇÃO: substitua os valores de exemplo abaixo pelos seus antes de publicar:
 * - nome: seu nome completo (ou como quer aparecer no LinkedIn)
 * - linkedin: URL do seu perfil (ex.: https://www.linkedin.com/in/joao-silva)
 * - github: URL do seu perfil no GitHub
 * - repositorio: URL do repositório deste projeto no GitHub
 */
export interface Autor {
  nome: string
  descricao: string
  linkedin: string
  github: string
  repositorio: string
}

export const AUTOR: Autor = {
  nome: 'João Rosauro Tosta de Andrade',
  descricao: 'Estudante de Administração no Ibmec · mercado financeiro e consultoria',
  linkedin: 'https://www.linkedin.com/in/joaorosauro/',
  github: 'https://github.com/Lockismo',
  repositorio: 'https://github.com/Lockismo/carteira-lab',
}
