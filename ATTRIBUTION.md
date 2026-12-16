# Words model attribution

Youssef Farhan and Abdessalam Ait Madi (2026). [DynASL-24: Dynamic American Sign Language (ASL) Recognition Dataset, v1.0](https://zenodo.org/records/21462002). Zenodo. DOI [10.5281/zenodo.21462002](https://doi.org/10.5281/zenodo.21462002). Licensed under [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/).

Signify filtered out poorly tracked and duplicate sequences, converted hand coordinates to normalized motion features and trained a new classifier. The dataset authors do not endorse Signify.

The [weights](src/words/dynasl.bin) and [settings](src/words/dynasl.json) are distributed under CC BY 4.0. Keep the credit, source and license link with copies, and describe any changes. The source code retains the [MIT license](LICENSE). No raw recordings are included.

See the [model card](docs/models/words.md) for evaluation, limitations and retraining.

## Offline PopSign evaluation

Thad Starner et al., [PopSign ASL v1.0: An Isolated American Sign Language Dataset Collected via Smartphones](https://signdata.cc.gatech.edu/res/doc/popsign_v1_0/popsign_v1_0_supplemental.pdf), NeurIPS 2023. Published by Georgia Institute of Technology and Deaf Professional Arts Network. [Original dataset and credits](https://signdata.cc.gatech.edu/view/datasets/popsign_v1_0/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

We sampled original game recordings, decoded and resized frames, extracted hand coordinates, resampled and pooled motion features and trained offline candidates. The authors and participants do not endorse Signify. No PopSign media, personal identifiers, extracted tracks or experimental checkpoints are included here.
