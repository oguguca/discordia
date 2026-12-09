import { IMAGE_CONTENT_TYPES } from '@discordia/shared';
import express from 'express';

/** O tipo real é conferido pelos bytes; o Content-Type só decide se o corpo é lido. */
export function readImage(maxBytes: number) {
  return express.raw({ type: [...IMAGE_CONTENT_TYPES], limit: maxBytes });
}
