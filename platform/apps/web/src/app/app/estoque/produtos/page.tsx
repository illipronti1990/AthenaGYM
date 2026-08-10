import dynamic from 'next/dynamic';
import { Page, PageHeader, PageContent, PageFilters, pageQualityAttrs } from '@movvo/ui';
import { requireAccessToken } from '@/lib/auth/token';
import { EstoqueNav } from '@/modules/inventory/components/EstoqueNav';
import { RouteLoading } from '@/components/ux/RouteLoading';

const ProductsPanel = dynamic(
  () =>
    import('@/modules/inventory/components/InventoryPanels').then((m) => m.ProductsPanel),
  { loading: () => <RouteLoading label="Carregando produtos…" /> },
);

export default async function EstoqueProdutosPage() {
  const accessToken = await requireAccessToken();
  return (
    <Page {...pageQualityAttrs()}>
      <PageHeader title="Produtos" description="Cadastro com SKU, preços, estoque e foto." />
      <PageFilters>
        <EstoqueNav />
      </PageFilters>
      <PageContent>
        <ProductsPanel accessToken={accessToken} />
      </PageContent>
    </Page>
  );
}
