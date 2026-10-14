import { useQuery } from '@tanstack/react-query';
import { projectsApi, resourcesApi, type AnalysisResponse, type ResourceLoadRow } from '../api/projects';

export const projectKeys = {
  list: ['projects'] as const,
  detail: (projectId: string) => ['project', projectId] as const,
  analysis: (projectId: string) => ['project', projectId, 'analysis'] as const,
  resources: (projectId: string) => ['project', projectId, 'resources'] as const,
};

export function useProjects() {
  return useQuery({
    queryKey: projectKeys.list,
    queryFn: async () => (await projectsApi.list()).projects,
  });
}

export function useProject(projectId: string | undefined) {
  return useQuery({
    queryKey: projectKeys.detail(projectId ?? ''),
    queryFn: () => projectsApi.snapshot(projectId as string),
    enabled: Boolean(projectId),
  });
}

export function useAnalysis(projectId: string | undefined, enabled = true) {
  return useQuery<AnalysisResponse>({
    queryKey: projectKeys.analysis(projectId ?? ''),
    queryFn: () => projectsApi.analysis(projectId as string),
    enabled: Boolean(projectId) && enabled,
  });
}

export function useResourceLoad(projectId: string | undefined) {
  return useQuery<ResourceLoadRow[]>({
    queryKey: projectKeys.resources(projectId ?? ''),
    queryFn: async () => (await resourcesApi.list(projectId as string)).resources,
    enabled: Boolean(projectId),
  });
}
