"""Run with the hand build's Python environment, no model or service needed."""
import unittest

import numpy as np
from scipy.ndimage import label

from hand_sculpt import finger_profile, resurface_thumbs, thumbnail


class HandSculptTest(unittest.TestCase):
    def test_one_nail_replaces_old_highlight(self):
        # The old highlight is on the side of the thumb. Both its color
        # and gloss should disappear, even where the new nail doesn't reach.
        curve = [[0, -1, 0], [0, 0, 0]]
        x, y = np.mgrid[-1:1:101j, -2:0:101j]
        p = np.stack([x.ravel(), y.ravel(), np.full(x.size, -0.5)], axis=1)
        nail = ((x.ravel() > 0.6) & (y.ravel() > -0.8)).astype(float)
        color = np.full_like(p, 120) + 40 * nail[:, None]
        patch = resurface_thumbs(p, np.zeros(len(p)), [[curve]], [0], color, nail, np.zeros(len(p)))
        self.assertEqual(label(nail.reshape(x.shape) > 0.5)[1], 1)
        old = (x.ravel() > 0.65) & (y.ravel() > -0.8)
        self.assertTrue(np.all(patch[old] == 1))
        self.assertTrue(np.all(nail[old] == 0))
        np.testing.assert_allclose(color[old], 120, atol=0.01)
        self.assertTrue(np.all(thumbnail(p * [1, 1, -1], curve, 0)[1] == 0))

    def test_profile_scales_with_actor(self):
        u = np.array([8, 10, 9, 7])
        t = np.array([1, 1.8, 2.9, 3.9])
        shape = finger_profile(u, u / 3, t, 11)
        np.testing.assert_allclose(shape, finger_profile(u * 2, u * 2 / 3, t, 22))
        self.assertGreater(shape[0], 1)
        self.assertLess(shape[-1], 1)


if __name__ == "__main__":
    unittest.main()
