"""Re-export the frozen MLP and verify the TypeScript forward pass."""
import json
from pathlib import Path
import subprocess

import numpy as np
import torch
from torch import nn


def load():
    ckpt = torch.load("backend/model/model.pt", map_location="cpu", weights_only=True)
    assert ckpt["label_classes"] == list("ABCDEFGHIJKLMNOPQRSTUVWXYZ")
    net = nn.Sequential(nn.Linear(63, 128), nn.ReLU(), nn.Dropout(),
                        nn.Linear(128, 64), nn.ReLU(), nn.Dropout(), nn.Linear(64, 26))
    net.load_state_dict({k.removeprefix("net."): v for k, v in ckpt["model_state_dict"].items()})
    return net.eval()


def reference(net):
    vectors = torch.randn((64, 21, 3), generator=torch.Generator().manual_seed(42))
    vectors[0] = 0
    vectors[1] = .5
    data = vectors - vectors[:, :1]
    scale = data.norm(dim=2).amax(1, keepdim=True)
    data /= torch.where(scale == 0, 1, scale).unsqueeze(-1)
    return vectors, net(data.flatten(1)).detach().numpy()


if __name__ == "__main__":
    model = load()
    weights = torch.cat([p.detach().flatten() for p in model.parameters()])
    Path("src/words/letters.bin").write_bytes(weights.numpy().astype("<f4").tobytes())
    x, expected = reference(model)
    output = subprocess.check_output(["node", "--import", "tsx", "ml/parity.mts"],
                                     input=json.dumps(x.tolist()).encode())
    error = np.abs(expected - np.asarray(json.loads(output))).max()
    print("Max absolute logit error", error)
    assert error <= 1e-4
