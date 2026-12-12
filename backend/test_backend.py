import os
import string
from pathlib import Path
from unittest.mock import patch

import numpy as np
import pytest
from fastapi.testclient import TestClient

from predict import SignPredictor


@pytest.fixture(scope="module")
def service():
    checkpoint = Path(__file__).parent / "model" / "model.pt"
    with patch.dict(os.environ, MODEL_PATH=str(checkpoint)):
        import main
        yield main


@pytest.fixture
def points():
    return [{"x": i / 32, "y": i / 64, "z": -i / 128} for i in range(21)]


def check_prediction(result):
    assert set(result) == {"predicted_sign", "confidence"}
    assert result["predicted_sign"] in list(string.ascii_uppercase)
    assert 0 <= result["confidence"] <= 1


def test_prediction(service, points):
    check_prediction(service.predictor.predict(points))


@pytest.mark.parametrize("count", [20, 22])
def test_wrong_length(service, points, count):
    invalid = points[:1] * count
    assert service.predictor.predict(invalid) == {"error": "invalid_landmarks"}
    response = TestClient(service.app).post("/predict", json={"landmarks": invalid})
    assert response.status_code == 422


def test_missing_coordinate(service, points):
    del points[7]["z"]
    assert service.predictor.predict(points) == {"error": "invalid_landmarks"}


def test_normalization():
    coords = np.arange(63, dtype=np.float32).reshape(21, 3)
    normalize = SignPredictor._normalize
    expected = normalize(coords)
    np.testing.assert_allclose(normalize(coords + [5, -2, 3]), expected, rtol=1e-6)
    np.testing.assert_allclose(normalize(coords * 3), expected, rtol=1e-6)
    np.testing.assert_allclose(np.linalg.norm(expected[-3:]), 1, rtol=1e-6)
    np.testing.assert_array_equal(expected[:3], 0)


def test_zero_scale(service, points):
    check_prediction(service.predictor.predict(points[:1] * 21))


def test_health(service):
    response = TestClient(service.app).get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_predict_endpoint(service, points):
    response = TestClient(service.app).post("/predict", json={"landmarks": points})
    assert response.status_code == 200
    check_prediction(response.json())
