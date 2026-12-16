export interface MethodologySourceItem {
  id: string;
  title: string;
  year: string;
  scope: string;
}

export const CLASSIFICATION_AND_SOURCES_TITLE = 'Классификация и источники';

/**
 * Вынесенный перечень научных источников и классификаций SoilAtlas.
 * Удобно редактировать совместно с научным руководителем.
 */
export const CLASSIFICATION_AND_SOURCES: MethodologySourceItem[] = [
  {
    id: 'ussr-1977',
    title: '«Классификация и диагностика почв СССР» (1977 г.)',
    year: '1977',
    scope: 'названия типов почв и индексы горизонтов (A–G)',
  },
  {
    id: 'kachinsky-1958',
    title: '«Полевой метод раскатывания в шнур» (Н. А. Качинский, 1958 г.)',
    year: '1958',
    scope: 'определение механического состава',
  },
];
