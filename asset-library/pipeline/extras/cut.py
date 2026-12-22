"""Cuts a painted figure from its plain ground."""

import cv2
import numpy as np


def outline(picture, patch=900):
    """True where the figure is. The ground's colour is read off the picture's own edges."""
    lab = cv2.cvtColor(picture.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    h, w = lab.shape[:2]
    edges = np.concatenate([lab[:12].reshape(-1, 3), lab[:, :12].reshape(-1, 3), lab[:, -12:].reshape(-1, 3)])
    away = np.linalg.norm((cv2.GaussianBlur(lab, (0, 0), 1) - np.median(edges, 0)) * [1, 1.6, 1.6], axis=-1)
    mask = cv2.morphologyEx((away > 9).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    _, label, stats, _ = cv2.connectedComponentsWithStats(mask)
    mask = label == 1 + stats[1:, 4].argmax()
    flood = np.pad(mask, 1).astype(np.uint8)
    cv2.floodFill(flood, np.zeros((h + 4, w + 4), np.uint8), (0, 0), 2)
    holes = flood[1:-1, 1:-1] == 0
    count, label, stats, _ = cv2.connectedComponentsWithStats(holes.astype(np.uint8))
    for i in range(1, count):
        if stats[i, 4] < patch:  # a small hole is a pale patch of the figure, a large one is ground seen through
            mask[label == i] = True
    return cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) > 0
