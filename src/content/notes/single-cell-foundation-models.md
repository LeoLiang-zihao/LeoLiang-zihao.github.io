---
title: "Single-cell foundation models: a reader's guide"
date: 2026-03-15
summary: "How Geneformer and scGPT turn single-cell transcriptomes into token sequences, what they are pretrained to do, and what I still find unclear."
topic: foundation-models
---

These are condensed reading notes on transformer-based foundation models for single-cell RNA-seq, centered on Geneformer and scGPT, with a short paragraph on models built on general-purpose language models. Most differences between these models follow from two choices: what they take as input and what they are trained to predict.

## The core idea

A single-cell RNA-seq experiment gives a count matrix with one row per cell and one column per gene. The foundation-model framing borrows from natural language processing:

- a **gene** plays the role of a token (a word),
- a **cell** is a sentence built from those tokens,
- a large collection of cells is the training corpus.

The workflow has two stages. In **pretraining**, a transformer is trained on millions of unlabeled cells with a self-supervised objective, usually predicting masked parts of the input from the rest. In **fine-tuning**, the pretrained weights are reused and adapted to a specific task (cell type annotation, batch integration, perturbation prediction) using a much smaller labeled dataset. The bet is that pretraining captures general structure in gene expression, such as which genes tend to be active together in which contexts, and that this transfers to tasks where labeled data are scarce.

Self-attention is the reason transformers seem a natural fit. Each gene's representation is updated using every other gene in the same cell, so the embedding of a gene depends on its cellular context. The same gene can be represented differently in a cardiomyocyte and in a T cell.

Two features of expression data make the analogy imperfect. First, genes in a cell have no natural order, unlike words in a sentence. Second, each gene carries a numeric value (its count), not just an identity. Geneformer and scGPT differ mainly in how they handle these two problems.

## Geneformer

Geneformer (Theodoris et al., 2023) was pretrained on **Genecorpus-30M**, about 30 million human single-cell transcriptomes collected from public data across a broad range of tissues. Cells with high mutational burden (malignant cells and immortalized lines) were excluded, along with likely doublets and damaged cells.

### Rank-value encoding

Geneformer solves both the ordering and the value problem with one device: it turns each cell into a ranked list of genes.

1. For each gene $g$, compute its non-zero median expression $m_g$ across the whole corpus.
2. For a cell $c$ with total count $T_c$, compute a normalized score $s_{gc} = (x_{gc} / T_c) / m_g$.
3. Sort genes within the cell by $s_{gc}$ in descending order and keep the top 2,048 as the input sequence of gene tokens.

Dividing by the corpus-wide median pushes down housekeeping genes that are highly expressed everywhere and pushes up genes such as transcription factors that may be lowly expressed but distinguish cell states. Because only the order is kept, the encoding is also less sensitive to technical factors that shift absolute counts. The cost, which the authors acknowledge, is that exact count information is discarded.

### Architecture and pretraining

The original model is a 6-layer BERT-style transformer encoder with 256-dimensional embeddings and 4 attention heads per layer, with an input length of 2,048 tokens. Pretraining uses masked language modeling: 15% of the gene tokens in each cell are masked and the model predicts which gene belongs in each masked position from the unmasked context. No labels are needed. Later releases of Geneformer are larger; the description here refers to the original paper.

### In silico perturbation

The most distinctive use of Geneformer is in silico perturbation, which falls out naturally from the rank-based input:

- **Deletion:** remove a gene's token from the cell's ranked list.
- **Activation:** move the gene's token to the front of the list.

The perturbed and original inputs are passed through the model, and the effect is measured as the shift in embedding, for example $1 - \cos(\mathbf{e}_{\text{orig}}, \mathbf{e}_{\text{pert}})$ for the cell embedding. Shifts can also be measured for individual downstream genes.

The paper uses this in several ways. Deleting known cardiomyopathy genes in fetal cardiomyocytes produced larger embedding shifts than deleting control genes, and the screen nominated TEAD4 as a candidate regulator, which CRISPR knockout in iPSC-derived cardiac microtissues supported. In a disease-modeling setting, the authors fine-tuned the model to distinguish non-failing from cardiomyopathy cardiomyocytes, then searched for perturbations that moved diseased cells toward the non-failing state; two candidates (GSN and PLN) improved contractile function when knocked out in an iPSC model carrying a TTN truncating mutation.

## scGPT

scGPT (Cui et al., 2024) takes a different route. The preprint version was pretrained on about 10 million blood and bone marrow cells; the published version describes a whole-human model trained on over 33 million cells. The released whole-human model has 12 transformer layers with 512-dimensional embeddings.

### Inputs: three tokens per position

Each gene position in a cell carries three pieces of information, each embedded separately and then summed:

- a **gene token** (the gene's identity),
- a **value token**, the expression value after **per-cell binning**: each cell's non-zero values are binned within that cell, so "high", "medium" and "low" mean roughly the same thing across cells sequenced at different depths,
- a **condition token** for metadata such as batch, modality or perturbation.

A cell embedding is read off either from a special `<cls>` position or by pooling over gene positions in the last layer.

Unlike Geneformer, scGPT keeps the expression value as a separate input, so it does not need to encode magnitude through order.

### Generative pretraining without a natural order

The name suggests left-to-right generation, but genes have no order, so scGPT uses a specialized attention mask instead. Genes are split into a "known" set, whose values are given, and an "unknown" set, whose values must be predicted. Unknown genes may attend to known genes and to themselves, but not to other unknown genes. Generation can then proceed iteratively: predict a set of unknown values, add the most confident predictions to the known set, and repeat. The pretraining loss is the error on the predicted expression values of the unknown genes. The same idea reappears in fine-tuning as gene expression prediction (GEP), together with a variant that predicts expression from the cell embedding (GEPC), which ties the cell-level representation to gene-level output.

When I first read this, the main confusion was how "generative" applies to an unordered set. The answer is that the model generates values for a chosen subset of genes conditioned on another subset; there is no sequence direction.

### Fine-tuning tasks

The same backbone is fine-tuned with different combinations of objectives:

- **Batch integration:** GEP and GEPC plus an elastic cell similarity term (ECS), a domain-adversarial term via gradient reversal (DAR) and domain-specific batch normalization. Evaluation balances biological conservation (clustering metrics on cell types) against batch mixing.
- **Cell type annotation:** a classification head trained on a labeled reference, applied to query cells.
- **Perturbation prediction:** input is a control cell plus a perturbation condition token; the target is the observed perturbed expression. On combinatorial perturbation data, test sets are stratified by how many of the perturbed genes were seen in training (0/2, 1/2 or 2/2 unseen), the last being hardest.
- **Multi-omic integration:** the vocabulary is extended so that chromatin accessibility peaks or proteins act as additional tokens, covering both paired data and mosaic data in which different batches measure different modality combinations.
- **Gene network inference:** gene embeddings are compared by cosine similarity to form a gene–gene graph, and clusters of this graph are read as gene programs.

## The language-model branch

A separate line of work skips the custom architecture and uses general-purpose language models directly. **Cell2Sentence** (Levine et al., 2024) ranks genes by expression and writes the top gene names as a plain-text string, a "cell sentence", then fine-tunes an off-the-shelf causal language model on these strings. The same model can then predict cell types, generate cells conditioned on a label, and produce text, and expression can be approximately recovered from rank. The follow-up C2S-Scale (Rizvi et al., 2025) scales this to models of up to 27 billion parameters. **CellWhisperer** (Schaefer et al., 2025) instead follows the CLIP recipe: a transcriptome encoder (Geneformer) and a biomedical text encoder are trained with a contrastive loss to place RNA-seq profiles and their text descriptions in a shared embedding space, using about one million profiles with AI-curated descriptions. A chat model built on top lets users query data in natural language, with an interface built into the CELLxGENE browser. Both approaches trade some numerical fidelity for access to text-based knowledge and interaction.

## Comparison

| | Geneformer | scGPT | Cell2Sentence | CellWhisperer |
|---|---|---|---|---|
| Cell as input | Ranked gene tokens (normalized by corpus median) | Gene + binned value + condition tokens | Ranked gene names as text | Transcriptome embedding paired with text |
| Expression magnitude | Only through rank | Explicit (per-cell bins) | Only through rank | Inherited from transcriptome encoder |
| Backbone | BERT-style encoder | Transformer with known/unknown attention mask | Pretrained causal language model | Dual encoder plus chat model |
| Pretraining objective | Masked gene identity | Masked expression value | Next-token prediction on text | Contrastive alignment |
| Typical uses | In silico deletion and activation, gene-level classification | Integration, annotation, perturbation, multi-omics | Annotation, conditional generation, text output | Natural-language search and annotation |

## Open questions from my notes

1. **What does a gene embedding network represent?** The scGPT network is a similarity graph over learned vectors. It recovers known modules, but similarity is symmetric and has no direction, while a regulatory network is directed. I am not sure how much of the network is regulation and how much is co-expression.
2. **Is in silico deletion a knockout?** Removing a token from a ranked list asks the model what cell is most consistent with the remaining genes. That is a statement about the training distribution, not about intervening on a gene. It is the same correlational-versus-causal gap that appears in any model trained only on observational data.
3. **How much is lost by ranking?** Geneformer and Cell2Sentence both discard magnitudes. For tasks such as dosage effects or differential expression, I would like to see direct comparisons against value-aware inputs on the same data.
4. **Zero-shot or fine-tuned?** Most reported gains come after fine-tuning. If a model only helps after task-specific training, the comparison should be against simpler models given the same training data, not against untrained baselines.
5. **Does the pretraining corpus decide the result?** In one Geneformer experiment, fine-tuning on 884 cells from the relevant tissue outperformed alternative methods trained on about 30,000 less specific cells, which suggests that relevance of the data can matter more than its size. If relevance dominates scale, "foundation" may be a strong word for what is transferred.

## References

- Theodoris CV, et al. Transfer learning enables predictions in network biology. *Nature*, 2023.
- Cui H, et al. scGPT: toward building a foundation model for single-cell multi-omics using generative AI. *Nature Methods*, 2024.
- Levine D, et al. Cell2Sentence: teaching large language models the language of biology. *ICML*, 2024.
- Rizvi SA, et al. Scaling large language models for next-generation single-cell analysis. *bioRxiv*, 2025.
- Schaefer M, Peneder P, et al. Multimodal learning enables chat-based exploration of single-cell data. *Nature Biotechnology*, 2025.
