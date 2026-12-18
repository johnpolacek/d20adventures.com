import json
from pathlib import Path
import shutil
import tempfile
import unittest

import cv2
import numpy as np

import face


class FacePipelineTests(unittest.TestCase):
    def test_landmark_sets_are_valid_and_symmetric(self):
        self.assertEqual(len(face.FACE_SURFACE), 398)
        self.assertEqual(len(set(face.FACE_SURFACE)), 398)
        surf = set(face.FACE_SURFACE)
        self.assertTrue(all(0 <= i < 729 for i in surf))

        self.assertEqual(len(face.EYES[0]), len(face.EYES[1]))
        self.assertEqual(len(face.EYE_INNER_RINGS[0]), len(face.EYE_INNER_RINGS[1]))
        self.assertEqual(len(face.BROWS[0]), len(face.BROWS[1]))
        self.assertIn(face.NOSE_TIP, surf)
        for outer in face.EYE_OUTER:
            self.assertIn(outer, surf)
        for group in (*face.EYES, *face.EYE_INNER_RINGS, *face.BROWS, face.LIPS, face.NOSE, face.FOREHEAD):
            self.assertTrue(set(group).issubset(surf))

    def test_rejects_blank_and_noise_images(self):
        blank = np.full((512, 512, 3), 128, dtype=np.uint8)
        noise = np.random.default_rng(0).integers(0, 255, (512, 512, 3), dtype=np.uint8)
        self.assertIsNone(face.points(blank))
        self.assertIsNone(face.points(noise))

    def test_crop_warp_fit_on_local_character(self):
        src = Path("asset-library/characters/wollandora-hi3d")
        needed = ("apose-front.png", "joints.json", "face.png", "head-own.png")
        if not all((src / f).is_file() for f in needed):
            self.skipTest("wollandora-hi3d source images are not present locally")

        with tempfile.TemporaryDirectory() as tmp:
            dst = Path(tmp)
            for name in needed:
                shutil.copy2(src / name, dst / name)

            face.main(["face.py", "crop", str(dst)])
            self.assertTrue((dst / "head-crop.png").is_file())
            spec = json.loads((dst / "face.json").read_text())
            self.assertEqual(spec["scale"], face.K)

            face.main(["face.py", "warp", str(dst)])
            self.assertTrue((dst / "apose-face.png").is_file())
            spec = json.loads((dst / "face.json").read_text())
            self.assertEqual(len(spec["face"]), 4)
            self.assertEqual(len(spec["nose"]), 2)

            face.main(["face.py", "fit", str(dst), "--eyes=painted"])
            for out_name in ("apose-face-fit.png", "apose-face-rough.png", "apose-face-normal.png"):
                self.assertTrue((dst / out_name).is_file())
            spec = json.loads((dst / "face.json").read_text())
            self.assertEqual(len(spec["ownEyes"]), 2)
            self.assertEqual(len(spec["fitFace"]), 4)
            rough = cv2.imread(str(dst / "apose-face-rough.png"), cv2.IMREAD_GRAYSCALE)
            self.assertIsNotNone(rough)
            self.assertLess(int(rough.min()), 80)  # glossy eye region (~0.24 * 255 = 61)
            self.assertGreater(int(rough.max()), 200)  # matte skin/brow/hair region


if __name__ == "__main__":
    unittest.main()
