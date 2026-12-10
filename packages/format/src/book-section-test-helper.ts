import { type BookItem, isBookContents, isDesignedSection, isTemplatedSection } from './book-section.ts'

export const isDefinedBookContents = (section: BookItem | undefined): boolean => section !== undefined && isBookContents(section)
export const isDefinedDesignedSection = (section: BookItem | undefined): boolean => section !== undefined && isDesignedSection(section)
export const isDefinedTemplatedSection = (section: BookItem | undefined): boolean => section !== undefined && isTemplatedSection(section)
