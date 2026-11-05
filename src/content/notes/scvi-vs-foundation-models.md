---
title: "When do you need a foundation model? scVI versus pretrained transformers"
date: 2026-06-20
summary: "A statistical comparison of scVI-style probabilistic models and single-cell foundation models, and a rule of thumb for choosing between them."
topic: foundation-models
---

Single-cell foundation models such as Geneformer and scGPT are often presented as the next step after earlier deep generative models. I wanted to check that framing by writing both kinds of model in the same terms: what is the probability model, what does the latent representation mean, and what can each one legitimately be used for. This note is the result. My conclusion is that they answer somewhat different questions, and that the choice depends more on the task than on which model is newer.

## scVI: an explicit generative model

scVI (Lopez et al., 2018) is a variational autoencoder for raw UMI counts. Its value, from a statistician's point of view, is that it writes down the data-generating process. For cell $n$ with batch label $s_n$ and gene $g$:

$$
\begin{aligned}
z_n &\sim \mathcal{N}(0, I) \\
\ell_n &\sim \text{LogNormal}\big(\mu_\ell(s_n), \sigma^2_\ell(s_n)\big) \\
\rho_n &= f_w(z_n, s_n) \\
\pi_{ng} &= f_h(z_n, s_n)_g \\
x_{ng} &\sim \text{ZINB}\big(\ell_n \rho_{ng},\ \theta_g,\ \pi_{ng}\big)
\end{aligned}
$$

Here $z_n$ is a low-dimensional cell state (10 dimensions by default), $\ell_n$ is a library-size factor with a batch-specific prior, $\rho_n$ is a vector of gene proportions produced by a decoder network with a softmax output, $\theta_g$ is a gene-specific dispersion, and $\pi_{ng}$ is a zero-inflation probability. The negative binomial handles overdispersion relative to Poisson; the zero-inflation term adds extra mass at zero. scvi-tools also offers a plain negative binomial likelihood, which drops $\pi_{ng}$.

Inference is amortized variational inference. An encoder network outputs a Gaussian $q(z_n \mid x_n, s_n)$ (and a log-normal $q(\ell_n \mid x_n, s_n)$), and the model maximizes the evidence lower bound

$$
\mathbb{E}_q\big[\log p(x_n \mid z_n, \ell_n, s_n)\big] - \mathrm{KL}\big(q(z_n \mid x_n, s_n)\,\|\,p(z_n)\big) - \mathrm{KL}\big(q(\ell_n \mid x_n, s_n)\,\|\,p(\ell_n \mid s_n)\big).
$$

The reconstruction term is a proper count log-likelihood, not a squared error on normalized data. Training uses mini-batches, which is what lets scVI scale to around a million cells.

### What $z$ means

Three constraints shape the latent space. The $\mathcal{N}(0, I)$ prior pulls similar cells together. The decoder receives the batch label $s_n$ directly, so $z_n$ does not need to encode batch, which is how batch correction is built into the model rather than applied afterwards. And the decoder is shared across all cells, so $z$ must explain variation in a way that generalizes. The result is a compressed summary of $P(X)$ under a specific model class. It captures co-expression structure; nothing in the model distinguishes cause from correlation.

### What scVI can generate

Because the likelihood is explicit, generation is native. Posterior predictive samples draw new counts from $p(x \mid z, \ell, s)$ for a given latent state. Normalized expression can also be decoded under a different batch label, answering "what would this cell look like if sequenced in batch $s'$". The scvi-tools documentation calls this counterfactual prediction but states that the term is used loosely, not in the causal-inference sense. That caveat is worth keeping in mind: both outputs are interpolations within the learned co-expression structure, not simulations of an intervention.

## scGen: perturbation by latent arithmetic

scGen (Lotfollahi et al., 2019) applies a simpler VAE to a perturbation question. Given control and stimulated cells for several cell types, predict the stimulated state of a cell type for which only controls are observed. The model is trained on log-normalized expression with a squared-error reconstruction loss, so the implied likelihood is Gaussian rather than count-based. Prediction is vector arithmetic in the latent space:

$$
\delta = \bar z_{\text{stim}} - \bar z_{\text{ctrl}}, \qquad \hat z = z_{\text{new, ctrl}} + \delta, \qquad \hat x = \text{decoder}(\hat z),
$$

where the averages are taken over training cells after balancing cell types. The working assumption is that the perturbation effect is approximately a constant shift in latent space, shared across cell types, while the nonlinear decoder turns that shared shift into cell-type-specific changes in gene space.

This is easy to state as a statistical assumption, which I count as a strength: it can be checked and it can fail. A response that differs qualitatively between cell types, or that depends on cell state within a type, is not well described by a single $\delta$.

## Foundation models in the same terms

Geneformer and scGPT are trained on tens of millions of cells with masked-prediction objectives: Geneformer predicts the identity of masked genes in a ranked list, and scGPT predicts masked expression values. Neither writes down a likelihood for the counts. Their cell representations are hidden states of a transformer, without a prior or a probabilistic interpretation. Batch handling differs: Geneformer relies on its rank encoding and on the diversity of its training data, while scGPT adds condition tokens and batch-correction objectives during fine-tuning.

Three lines of evidence shaped how I read their claims:

- **Zero-shot evaluation.** Kedzierska et al. (2025) evaluated Geneformer and scGPT embeddings without fine-tuning on cell type clustering and batch integration. In many settings they were matched or outperformed by simpler approaches, including highly variable gene selection, Harmony and scVI.
- **Scaling.** DenAdel et al. compared several architectures, from PCA to masked transformers, across pretraining sets of different size and composition drawn from about 22 million cells. Performance tended to plateau well before the full dataset was used, and naive attempts to add diversity gave limited gains.
- **Interpretability.** A recent sparse-autoencoder analysis of Geneformer and scGPT (Kendiukhov, 2026, preprint) found many interpretable features corresponding to pathways and functional modules. Yet only 3 of 48 transcription factors tested against CRISPRi data produced feature responses matching their known regulatory targets. The models seem to have learned organized co-expression knowledge, with little regulatory logic.

None of this says foundation models are useless. It says their advantage is not automatic, and that like scVI they learn from observational co-expression.

## Side by side

| | scVI (conditional VAE) | Foundation models (Geneformer, scGPT) |
|---|---|---|
| Training data | Thousands to millions of cells, one GPU | Tens of millions of cells, multi-GPU pretraining |
| Likelihood | Explicit ZINB or NB on raw counts | None for counts; masked-prediction loss |
| Representation | Low-dimensional $z$ with a Gaussian prior | Transformer hidden states |
| Batch effects | Covariate in the decoder | Encoding choices, data coverage, fine-tuning objectives |
| Generation | Native (posterior predictive) | Not native in the probabilistic sense |
| Rare states | Can be resolved by training on focused data | Can be diluted in a large, diverse corpus |
| Transfer | Reference mapping (scArches) | Fine-tuning, adapters, probing |
| Cross-species | Limited by gene matching | Shared gene vocabulary may help |
| What is learned | Co-expression | Co-expression |

## A decision framework

The working example in my notes was exhausted T cells. Which model to use depends on what is being asked.

- **Describe or denoise a focused population** (typical profiles, imputation, visualization of exhaustion substates). Train scVI on the focused dataset. With fewer cell types competing for latent dimensions, fine distinctions such as progenitor versus terminal exhaustion have more room, and the model is fast and has a clear probabilistic reading. The cost is losing the global context.
- **Place the population in a global atlas.** Use a pretrained reference and map the query onto it rather than retraining. scArches (Lotfollahi et al., 2022) does this for scVI-family models by fine-tuning only the new batch-specific parameters, and scvi-hub (Ergen et al., 2025) distributes such pretrained references, including atlas-scale ones.
- **Predict the effect of an intervention** (for example, what an exhausted T cell becomes after knocking out a regulator). Neither scVI nor a general foundation model answers this directly. A dedicated perturbation model such as scGen, or one trained on perturbation screens, is closer to the question, though it still learns from co-expression and its assumptions (such as a shared latent shift) need checking.
- **Compare across species.** This is where a shared gene-token vocabulary could give foundation models a real advantage over gene-matched approaches.

The practical recommendation is not to choose only one. Train scVI on the focused data and also map the same cells onto a pretrained reference, then compare. Where the two agree, the structure is probably robust. Where they disagree, either a batch effect has not been removed or a rare state is underrepresented in the global atlas, and both are worth knowing.

## References

- Lopez R, Regier J, Cole MB, Jordan MI, Yosef N. Deep generative modeling for single-cell transcriptomics. *Nature Methods*, 2018.
- Lotfollahi M, Wolf FA, Theis FJ. scGen predicts single-cell perturbation responses. *Nature Methods*, 2019.
- Lotfollahi M, et al. Mapping single-cell data to reference atlases by transfer learning. *Nature Biotechnology*, 2022.
- Kedzierska KZ, Crawford L, Amini AP, Lu AX. Zero-shot evaluation reveals limitations of single-cell foundation models. *Genome Biology*, 2025.
- DenAdel A, et al. Evaluating the role of pre-training dataset size and diversity on single-cell foundation model performance. *bioRxiv*, 2024; published in *Nature Methods*, 2026.
- Ergen C, et al. Scvi-hub: an actionable repository for model-driven single-cell analysis. *Nature Methods*, 2025.
- Kendiukhov I. Sparse autoencoders reveal organized biological knowledge but minimal regulatory logic in single-cell foundation models. *arXiv* preprint, 2026.
