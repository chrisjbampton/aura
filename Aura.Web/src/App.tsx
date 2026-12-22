import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AppShell } from './components/layout/AppShell'
import { Overview } from './pages/Overview'
import { NodeList } from './pages/NodeList'
import { NodeDetail } from './pages/NodeDetail'
import { Hierarchy } from './pages/Hierarchy'
import { VocabPage } from './pages/VocabPage'
import { DocsBrowser } from './pages/DocsBrowser'
import { Guides } from './pages/Guides'
import { SettingsPage } from './pages/SettingsPage'
import { FileViewerPage } from './pages/FileViewerPage'
import { Agents } from './pages/Agents'
import { Workstream } from './pages/Workstream'
import { AgenticList } from './pages/AgenticList'
import { AgenticRun } from './pages/AgenticRun'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
})

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<Overview />} />
            <Route path="nodes" element={<NodeList />} />
            <Route path="nodes/:key" element={<NodeDetail />} />
            <Route path="hierarchy" element={<Hierarchy />} />
            <Route path="agents" element={<Agents />} />
            <Route path="work/:key" element={<Workstream />} />
            <Route path="agentic" element={<AgenticList />} />
            <Route path="agentic/:key" element={<AgenticRun />} />
            <Route path="vocab" element={<VocabPage />} />
            <Route path="docs" element={<DocsBrowser />} />
            <Route path="guides" element={<Guides />} />
            <Route path="guides/:slug" element={<Guides />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
          <Route path="files/:folder/:filename" element={<FileViewerPage />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}

export default App
