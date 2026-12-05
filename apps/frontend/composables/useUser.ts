import type { UserDto } from 'shared';
import { z } from 'zod';

import { userFormSchema, type UserFormData, type ValidationErrors } from '~/types/user';

const requiredProfileFields = [
  { key: 'firstName', label: 'Prénom' },
  { key: 'lastName', label: 'Nom' },
  { key: 'address', label: 'Adresse' },
  { key: 'city', label: 'Ville' },
  { key: 'phoneNumber', label: 'Téléphone' },
] as const satisfies readonly { key: keyof UserFormData; label: string }[];

export const useUser = () => {
  const { callApi } = useApi();

  // State management
  const userData = useState<UserDto | null>('userData', () => null);
  const users = useState<UserDto[]>('users', () => []);
  const loading = useState<boolean>('userLoading', () => false);
  const error = useState<string | null>('userError', () => null);
  const updating = useState<boolean>('userUpdating', () => false);
  const updateError = useState<string | null>('userUpdateError', () => null);
  const updateSuccess = useState<boolean>('userUpdateSuccess', () => false);

  /**
   * Fetch the current user's data
   */
  const getUser = async (): Promise<UserDto> => {
    try {
      loading.value = true;
      error.value = null;
      const user = await callApi<UserDto>('/user/me');
      userData.value = user;
      return user;
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'Impossible de charger les données utilisateur';
      error.value = errorMessage;
      console.error('Failed to fetch user data:', err);
      throw new Error(errorMessage);
    } finally {
      loading.value = false;
    }
  };

  /**
   * Fetch all users
   */
  const getUsers = async (): Promise<UserDto[]> => {
    try {
      const fetchedUsers = await callApi<UserDto[]>('/users');
      users.value = fetchedUsers;
      return fetchedUsers;
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'Impossible de charger la liste des utilisateurs';
      console.error('Failed to fetch users:', err);
      throw new Error(errorMessage);
    }
  };

  /**
   * Create a new user
   */
  const createUser = async (email: string): Promise<UserDto> => {
    try {
      updating.value = true;
      updateError.value = null;

      const newUser = await callApi<UserDto>('/users', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });

      // Add the new user to the list
      users.value.push(newUser);

      return newUser;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Impossible de créer le contact';
      updateError.value = errorMessage;
      console.error('Failed to create user:', err);
      throw new Error(errorMessage);
    } finally {
      updating.value = false;
    }
  };

  const getMissingProfileFields = (user: UserDto | null | undefined) =>
    requiredProfileFields.filter(({ key }) => !user?.[key]?.trim());

  const isProfileComplete = (user: UserDto | null | undefined): boolean =>
    getMissingProfileFields(user).length === 0;

  /**
   * Update the current user's data
   */
  const updateUser = async (formData: UserFormData): Promise<void> => {
    try {
      updating.value = true;
      updateError.value = null;
      updateSuccess.value = false;

      userData.value = await callApi<UserDto>('/user/me', {
        method: 'PATCH',
        body: JSON.stringify(formData),
      });

      updateSuccess.value = true;
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'Impossible de mettre à jour les informations';
      updateError.value = errorMessage;
      console.error('Failed to update user data:', err);
      throw new Error(errorMessage);
    } finally {
      updating.value = false;
    }
  };

  /**
   * Admin update user status
   */
  const adminUpdateUser = async (
    userId: string,
    data: { isActive?: boolean; activeUntil?: Date | null },
  ): Promise<UserDto> => {
    try {
      updating.value = true;
      updateError.value = null;

      const user = await callApi<UserDto>(`/user/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      });

      // Update the users list if it exists
      const userIndex = users.value.findIndex((u) => u.id === userId);
      if (userIndex !== -1) {
        users.value[userIndex] = user;
      }

      return user;
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : "Impossible de mettre à jour l'utilisateur";
      updateError.value = errorMessage;
      console.error('Failed to update user:', err);
      throw new Error(errorMessage);
    } finally {
      updating.value = false;
    }
  };

  /**
   * Validate user form data
   */
  const validateUserForm = (
    formData: UserFormData,
  ): { isValid: boolean; errors: ValidationErrors } => {
    const errors: ValidationErrors = {
      firstName: '',
      lastName: '',
      address: '',
      city: '',
      phoneNumber: '',
    };

    try {
      userFormSchema.parse(formData);
      return { isValid: true, errors };
    } catch (err) {
      if (err instanceof z.ZodError) {
        err.issues.forEach((issue) => {
          const field = issue.path[0] as keyof ValidationErrors;
          if (field in errors) {
            errors[field] = issue.message;
          }
        });
      }
      return { isValid: false, errors };
    }
  };

  const getUserName = (userId: string): string => {
    const user = users.value.find((u) => u.id === userId);
    if (!user) return userId;
    if (user.firstName || user.lastName)
      return [user.firstName, user.lastName].filter(Boolean).join(' ');
    return user.email;
  };

  return {
    // State
    userData,
    users,
    loading,
    error,
    updating,
    updateError,
    updateSuccess,
    // Methods
    getUser,
    getUsers,
    createUser,
    updateUser,
    adminUpdateUser,
    validateUserForm,
    getMissingProfileFields,
    isProfileComplete,
    getUserName,
  };
};
